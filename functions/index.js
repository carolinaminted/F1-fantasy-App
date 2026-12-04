
/**
 * Firebase Cloud Functions for F1 Fantasy League (Gen 2)
 */

const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onDocumentWritten } = require("firebase-functions/v2/firestore");
const { setGlobalOptions } = require("firebase-functions/v2");
const { defineSecret } = require("firebase-functions/params");
const functions = require("firebase-functions");
const logger = functions.logger;
const admin = require("firebase-admin");
const nodemailer = require("nodemailer");
const { resolveRuntimeTarget } = require("./runtime-target");
const { resolveRuntimeServiceAccount, resolveDeployProjectId } = require("./runtime-service-account");
const { resolveEmailSecretNames } = require("./email-secrets");
const { parseScoredEventIds } = require("./season-config");
const { concludeSeason } = require("./season-ops/conclude");
const { archiveSeason } = require("./season-ops/archive");
const { resetSeason } = require("./season-ops/reset");
const { backupLeague } = require("./season-ops/backup");
const { resolveBackupBucket } = require("./backup-buckets");
const { LONG_RUNNING } = require("./deploy-targets");
const { openSeason } = require("./season-ops/open");
const { evaluateCodeAttempt, REGISTRATION_WINDOW_MS, newVerificationToken } = require("./auth-code");
const { resolveClientIp } = require("./client-ip");
const { normalizeEmail } = require("./email-address");
const guards = require("./auth-guards");
const { setAdminRole } = require("./admin-role");
const crypto = require("node:crypto");
const { INVITE_ERROR, isWellFormedCode, isRedeemable } = require("./invite-state");
const invitationCodes = require("./invitation-codes");
const registration = require("./registration");

// Run as a dedicated least-privilege account instead of the default compute service account,
// which holds roles/editor. See runtime-service-account.js for which identity lands where.
const runtimeServiceAccount = resolveRuntimeServiceAccount();
if (runtimeServiceAccount) {
  setGlobalOptions({ serviceAccount: runtimeServiceAccount });
}

// The Gmail app password, declared here rather than bound after the deploy. See email-secrets.js
// for why that distinction matters and which projects are listed.
//
// An unlisted project (formula-fantasy-1) resolves to null: no secrets are declared, and the
// handlers fall back to reading EMAIL_USER / EMAIL_PASS from the environment, which is what that
// project does today.
const emailSecretNames = resolveEmailSecretNames();
const emailSecrets = emailSecretNames
  ? { user: defineSecret(emailSecretNames.user), pass: defineSecret(emailSecretNames.pass) }
  : null;

// Passed as the `secrets:` option on the two email handlers, so firebase-tools binds them.
const emailSecretParams = emailSecrets ? [emailSecrets.user, emailSecrets.pass] : [];

/**
 * The Gmail credentials, read at call time. `.value()` must not be hoisted to module scope —
 * during discovery the secret has no value yet, and reading it there would bake in an empty one.
 */
const emailCredentials = () => ({
  user: emailSecrets ? emailSecrets.user.value() : process.env.EMAIL_USER,
  pass: emailSecrets ? emailSecrets.pass.value() : process.env.EMAIL_PASS,
});

const runtimeTarget = resolveRuntimeTarget();
if (runtimeTarget) {
  admin.initializeApp({ projectId: runtimeTarget.firebaseProjectId });
} else {
  admin.initializeApp();
}
const db = admin.firestore();

// --- CONSTANTS ---
const DEFAULT_POINTS = {
  grandPrixFinish: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1],
  sprintFinish: [8, 7, 6, 5, 4, 3, 2, 1],
  fastestLap: 3,
  gpQualifying: [3, 2, 1],
  sprintQualifying: [3, 2, 1],
};

// --- SHARED SCORING ENGINE ---

const getDriverPoints = (driverId, resultList, pointsList) => {
    if (!driverId || !resultList || !pointsList) return 0;
    const idx = resultList.indexOf(driverId);
    return idx !== -1 ? (pointsList[idx] || 0) : 0;
};

const calculateEventScore = (picks, results, system, drivers) => {
    if (!picks || !results) return { total: 0, breakdown: { gp: 0, sprint: 0, quali: 0, fl: 0, p22: 0 } };

    const getTeamId = (driverId) => {
        if(results.driverTeams && results.driverTeams[driverId]) return results.driverTeams[driverId];
        const d = drivers.find(drv => drv.id === driverId);
        return d ? d.constructorId : null;
    };

    let gpPoints = 0, sprintPoints = 0, qualiPoints = 0, flPoints = 0, p22Count = 0;

    const teamIds = [...(picks.aTeams || []), picks.bTeam].filter(Boolean);
    results.grandPrixFinish?.forEach((dId, idx) => {
        if (dId && teamIds.includes(getTeamId(dId))) gpPoints += (system.grandPrixFinish[idx] || 0);
    });
    results.sprintFinish?.forEach((dId, idx) => {
        if (dId && teamIds.includes(getTeamId(dId))) sprintPoints += (system.sprintFinish[idx] || 0);
    });
    results.gpQualifying?.forEach((dId, idx) => {
        if (dId && teamIds.includes(getTeamId(dId))) qualiPoints += (system.gpQualifying[idx] || 0);
    });
    results.sprintQualifying?.forEach((dId, idx) => {
        if (dId && teamIds.includes(getTeamId(dId))) qualiPoints += (system.sprintQualifying[idx] || 0);
    });

    const driverIds = [...(picks.aDrivers || []), ...(picks.bDrivers || [])].filter(Boolean);
    driverIds.forEach(dId => {
        gpPoints += getDriverPoints(dId, results.grandPrixFinish, system.grandPrixFinish);
        sprintPoints += getDriverPoints(dId, results.sprintFinish, system.sprintFinish);
        qualiPoints += getDriverPoints(dId, results.gpQualifying, system.gpQualifying);
        qualiPoints += getDriverPoints(dId, results.sprintQualifying, system.sprintQualifying);
    });

    if (picks.fastestLap && picks.fastestLap === results.fastestLap) {
        flPoints += system.fastestLap;
    }

    // P22 Tracker Logic
    if (results.p22Driver && driverIds.includes(results.p22Driver)) {
        p22Count = 1;
    }

    let total = gpPoints + sprintPoints + qualiPoints + flPoints;

    if (picks.penalty && picks.penalty > 0) {
        const deduction = Math.ceil(total * picks.penalty);
        total -= deduction;
    }

    return { total, breakdown: { gp: gpPoints, sprint: sprintPoints, quali: qualiPoints, fl: flPoints, p22: p22Count } };
};

/**
 * Clean Sweep Recalculation
 * Processes every user against every completed result to ensure 100% integrity.
 */
const recalculateEntireLeague = async () => {
    logger.info("Starting recalculateEntireLeague...");
    
    // Fetch picks, results, config, user profiles, AND cancelled events
    const [resultsSnap, picksSnap, scoringSnap, entitiesSnap, usersSnap, cancelledSnap, seasonSnap] = await Promise.all([
        db.collection('app_state').doc('race_results').get(),
        db.collection('userPicks').get(),
        db.collection('app_state').doc('scoring_config').get(),
        db.collection('app_state').doc('entities').get(),
        db.collection('users').get(),
        db.collection('app_state').doc('cancelled_events').get(),
        db.collection('season_config').doc('current').get()
    ]);

    const scoredEventIds = parseScoredEventIds(seasonSnap);

    if (!resultsSnap.exists) {
        logger.warn("Recalculation aborted: No race results found.");
        return 0;
    }

    const raceResults = resultsSnap.data();
    const driversList = entitiesSnap.exists ? (entitiesSnap.data().drivers || []) : [];
    
    // Create Map of UserID -> DisplayName
    const userProfileMap = {};
    usersSnap.forEach(doc => {
        userProfileMap[doc.id] = doc.data().displayName || 'Unknown Team';
    });
    
    let pointsSystem = DEFAULT_POINTS;
    if (scoringSnap.exists) {
        const data = scoringSnap.data();
        if (data.profiles && data.activeProfileId) {
            const active = data.profiles.find(p => p.id === data.activeProfileId);
            if (active) pointsSystem = active.config;
        } else if (!data.profiles) {
            pointsSystem = data; 
        }
    }

    // Build set of cancelled event IDs
    const cancelledEventIds = new Set(
        cancelledSnap.exists && cancelledSnap.data().events
            ? Object.keys(cancelledSnap.data().events)
            : []
    );
    if (cancelledEventIds.size > 0) {
        logger.info(`Excluding ${cancelledEventIds.size} cancelled event(s): ${[...cancelledEventIds].join(', ')}`);
    }

    const leaderboardScores = [];

    picksSnap.forEach(pickDoc => {
        const userId = pickDoc.id;
        const allUserPicks = pickDoc.data();
        
        let totalPoints = 0;
        let breakdown = { gp: 0, sprint: 0, quali: 0, fl: 0, p22: 0 };

        Object.keys(allUserPicks).forEach(eventId => {
            // Picks are keyed by event id and outlive the calendar, so only events the season
            // config names may score — otherwise a prior-season pick keeps scoring here.
            if (!scoredEventIds.has(eventId)) return;
            // Skip cancelled events — no points awarded
            if (cancelledEventIds.has(eventId)) return;
            const result = raceResults[eventId];
            if (result) {
                const systemToUse = result.scoringSnapshot || pointsSystem;
                const score = calculateEventScore(allUserPicks[eventId], result, systemToUse, driversList);
                totalPoints += score.total;
                breakdown.gp += score.breakdown.gp;
                breakdown.sprint += score.breakdown.sprint;
                breakdown.quali += score.breakdown.quali;
                breakdown.fl += score.breakdown.fl;
                if (score.breakdown.p22) {
                    breakdown.p22 = (breakdown.p22 || 0) + score.breakdown.p22;
                }
            }
        });

        // Use the name from the users collection, fallback to ID if completely missing
        const displayName = userProfileMap[userId] || `Team ${userId.substring(0, 4)}`;

        leaderboardScores.push({ userId, displayName, totalPoints, breakdown });
    });

    leaderboardScores.sort((a, b) => b.totalPoints - a.totalPoints);

    // public_users.rank is the only rank the app shows; the client never re-ranks.
    // Standard competition ranking: tied points share a rank (1, 2, 2, 4).
    leaderboardScores.forEach((score, index) => {
        const prev = leaderboardScores[index - 1];
        score.rank = prev && prev.totalPoints === score.totalPoints ? prev.rank : index + 1;
    });

    const batch = db.batch();
    leaderboardScores.forEach((score) => {
        const publicRef = db.collection('public_users').doc(score.userId);
        batch.set(publicRef, {
            displayName: score.displayName, // Repair name
            totalPoints: score.totalPoints,
            breakdown: score.breakdown,
            rank: score.rank,
            lastUpdated: admin.firestore.FieldValue.serverTimestamp()
        }, { merge: true });
    });

    await batch.commit();
    logger.info(`recalculateEntireLeague complete. Processed ${leaderboardScores.length} users.`);
    return leaderboardScores.length;
};

// --- AUTH & RATE LIMIT UTILS ---

const getClientIp = (request) => {
    const raw = request.rawRequest;
    return resolveClientIp(raw?.headers, raw?.ip || raw?.socket?.remoteAddress);
};

const checkRateLimit = async (request, operation, limit, windowSeconds) => {
    const ip = getClientIp(request);
    const safeIp = ip.replace(/[^a-zA-Z0-9]/g, '_');
    const docRef = db.collection('rate_limits_ip').doc(`${operation}_${safeIp}`);

    await db.runTransaction(async (t) => {
        const doc = await t.get(docRef);
        const now = admin.firestore.Timestamp.now();
        let data = doc.exists ? doc.data() : null;

        if (!data || now.seconds > data.resetTime.seconds) {
            t.set(docRef, {
                count: 1,
                resetTime: new admin.firestore.Timestamp(now.seconds + windowSeconds, 0)
            });
        } else {
            if (data.count >= limit) {
                // The raw header is logged so the trusted hop count in client-ip.js can be checked against real traffic.
                logger.warn("rate_limited", { event: "rate_limited", operation, ip, xForwardedFor: request.rawRequest?.headers?.["x-forwarded-for"] ?? null });
                throw new HttpsError('resource-exhausted', `Too many attempts. Please try again in ${Math.ceil((data.resetTime.seconds - now.seconds) / 60)} minutes.`);
            }
            t.update(docRef, { count: data.count + 1 });
        }
    });
};

const requireAdmin = (request, action) => guards.requireAdmin(request, action, logger);

// --- EXPORTED FUNCTIONS ---

exports.updateLeaderboardOnResults = onDocumentWritten(
    { document: 'app_state/race_results', memory: "512MiB", timeoutSeconds: 300 }, 
    async (event) => {
        if (!event.data || !event.data.after.exists) return;
        logger.info("Auto-sync triggered by results update.");
        await recalculateEntireLeague();
    }
);

exports.updateLeaderboardOnCancellation = onDocumentWritten(
    { document: 'app_state/cancelled_events', memory: "512MiB", timeoutSeconds: 300 },
    async (event) => {
        logger.info("Auto-sync triggered by event cancellation/restoration.");
        await recalculateEntireLeague();
    }
);

exports.manualLeaderboardSync = onCall({ cors: true }, async (request) => {
    requireAdmin(request, 'manual sync');

    await checkRateLimit(request, 'manual_sync', 5, 300);

    try {
        const count = await recalculateEntireLeague();
        return { success: true, usersProcessed: count };
    } catch (err) {
        logger.error("manualLeaderboardSync internal failure:", err);
        throw new HttpsError('internal', 'Recalculation failed on server.');
    }
});

/**
 * One admin-only callable per season lifecycle step. The step modules enforce every precondition
 * and throw a message written for the admin, which is passed back as failed-precondition.
 */
const seasonOpCallable = (action, run, options = {}) => onCall({ cors: true, ...options }, async (request) => {
    requireAdmin(request, action);
    await checkRateLimit(request, 'season_ops', 5, 300);
    const seasonId = request.data && request.data.seasonId;
    if (typeof seasonId !== 'string' || !seasonId) {
        throw new HttpsError('invalid-argument', 'seasonId is required.');
    }
    const log = (ok) => db.collection('admin_logs').add({
        action, seasonId, uid: request.auth.uid, ok, at: admin.firestore.FieldValue.serverTimestamp(),
    });
    try {
        const result = await run(db, { seasonId, FieldValue: admin.firestore.FieldValue });
        await log(result.ok !== false);
        return result;
    } catch (err) {
        await log(false);
        logger.error(`${action} failed:`, err);
        throw new HttpsError('failed-precondition', err.message);
    }
});

exports.concludeSeason = seasonOpCallable('season_conclude', concludeSeason);
exports.archiveSeason = seasonOpCallable('season_archive', archiveSeason, LONG_RUNNING.archiveSeason);
// The export runs against the data plane, which on the portal is not the hosting project.
const dataProjectId = runtimeTarget ? runtimeTarget.firebaseProjectId : resolveDeployProjectId();
const exportDocuments = async (request) => {
    const client = new admin.firestore.v1.FirestoreAdminClient();
    const [operation] = await client.exportDocuments(request);
    await operation.promise();
    return { name: operation.name };
};
exports.backupLeague = seasonOpCallable('season_backup', (database, { seasonId, FieldValue }) => backupLeague(database, {
    seasonId, FieldValue, exportDocuments, projectId: dataProjectId, bucket: resolveBackupBucket(dataProjectId),
}), LONG_RUNNING.backupLeague);
exports.startNewSeason = seasonOpCallable('season_start', resetSeason, LONG_RUNNING.startNewSeason);
exports.openSeason = seasonOpCallable('season_open', openSeason);

exports.setAdminRole = onCall({ cors: true }, async (request) => {
    const actor = requireAdmin(request, 'set_admin_role');
    await checkRateLimit(request, 'set_admin_role', 10, 300);

    const { uid, admin: grant } = request.data || {};
    const result = await setAdminRole({ auth: admin.auth(), db }, { actorUid: actor.uid, uid, admin: grant });
    await guards.logAdminActionServer(db, admin.firestore.FieldValue, actor, {
        action: 'set_admin_role',
        changes: `${grant ? 'Granted' : 'Revoked'} admin for ${uid}`,
    });
    logger.info('admin_action', { event: 'admin_action', action: 'set_admin_role', uid: actor.uid, target: uid, admin: grant });
    return result;
});

exports.createInvitationCodes = onCall({ cors: true }, async (request) => {
    const actor = requireAdmin(request, 'create_invitation_codes');
    await checkRateLimit(request, 'create_invitation_codes', 10, 300);

    const codes = await invitationCodes.createInvitationCodes(db, admin.firestore.FieldValue, {
        count: request.data?.count,
        createdBy: actor.uid,
    });
    await guards.logAdminActionServer(db, admin.firestore.FieldValue, actor, {
        action: 'create_invitation_codes',
        changes: `Created ${codes.length} invitation code(s)`,
    });
    logger.info('admin_action', { event: 'admin_action', action: 'create_invitation_codes', uid: actor.uid, count: codes.length });
    return { codes };
});

exports.registerMember = onCall({ cors: true }, async (request) => {
    await checkRateLimit(request, 'register_member', 5, 600);
    return registration.registerMember(
        { db, auth: admin.auth(), FieldValue: admin.firestore.FieldValue, logger },
        request.data,
        Date.now(),
    );
});

exports.sendAuthCode = onCall({ cors: true, memory: "512MiB", secrets: emailSecretParams }, async (request) => {
  const email = normalizeEmail(request.data.email);
  if (!email) throw new HttpsError("invalid-argument", "A valid email address is required");

  await checkRateLimit(request, 'send_auth_code', 3, 600);
  await registration.claimInviteForEmail(db, admin.firestore.FieldValue, request.data?.invitationCode, email);

  const rateLimitRef = db.collection("rate_limits").doc(email);
  const rateLimitDoc = await rateLimitRef.get();
  if (rateLimitDoc.exists) {
      const lastAttempt = rateLimitDoc.data().lastAttempt;
      if (lastAttempt && Date.now() - lastAttempt.toMillis() < 60000) {
          throw new HttpsError("resource-exhausted", "Too many attempts. Please wait 1 minute.");
      }
  }
  await rateLimitRef.set({ lastAttempt: admin.firestore.FieldValue.serverTimestamp() });

  const credentials = emailCredentials();
  let gmailEmail = credentials.user || "your-email@gmail.com";
  let gmailPassword = credentials.pass || "your-app-password";
  
  const code = crypto.randomInt(100000, 1000000).toString();
  await db.collection("email_verifications").doc(email).set({
    code: code, email: email, expiresAt: Date.now() + 600000,
    createdAt: admin.firestore.FieldValue.serverTimestamp()
  });

  if (gmailEmail === "your-email@gmail.com" || gmailPassword === "your-app-password") {
      throw new HttpsError("failed-precondition", "Email service not configured.");
  }

  const transporter = nodemailer.createTransport({ service: "gmail", auth: { user: gmailEmail, pass: gmailPassword } });
  
  // Updated Email Template with "Lights Out League" branding and carbon fiber styling
  const htmlContent = `
    <div style="background-color: #0A0A0A; color: #F5F5F5; font-family: 'Arial', sans-serif; padding: 40px; text-align: center; border-radius: 12px; max-width: 600px; margin: 0 auto; border: 1px solid #2C2C2C;">
      <div style="margin-bottom: 40px;">
        <!-- Logo Approximation -->
        <div style="font-size: 36px; font-weight: 900; font-style: italic; line-height: 1; letter-spacing: -1px; margin-bottom: 5px;">
          <span style="color: #DA291C;">LIGHTS</span> <span style="color: #FFFFFF;">OUT</span>
        </div>
        <div style="font-size: 14px; font-weight: 400; letter-spacing: 0.4em; color: #FFFFFF;">
          LEAGUE
        </div>
      </div>
      
      <div style="margin-bottom: 25px; font-size: 16px; color: #C0C0C0;">
        Your verification code is:
      </div>
      
      <div style="background-color: #1a1a1a; color: #FFFFFF; font-size: 42px; font-weight: bold; letter-spacing: 8px; padding: 25px; border-radius: 8px; border: 1px solid #DA291C; display: inline-block; margin-bottom: 30px; box-shadow: 0 0 15px rgba(218, 41, 28, 0.2);">
        ${code}
      </div>
      
      <div style="font-size: 12px; color: #666666; margin-top: 20px; border-top: 1px solid #333333; padding-top: 20px;">
        This code expires in 10 minutes.<br/>
        If you didn't request this, please ignore this email.
      </div>
    </div>
  `;

  await transporter.sendMail({
    from: `"Lights Out League" <${gmailEmail}>`,
    to: email,
    subject: "Your Verification Code",
    html: htmlContent
  });
  return { success: true };
});

exports.verifyAuthCode = onCall({ cors: true }, async (request) => {
    const email = normalizeEmail(request.data.email);
    const { code } = request.data;
    if (!email || !code) return { valid: false, message: "Missing data" };

    await checkRateLimit(request, 'verify_auth_code', 10, 600);

    const docRef = db.collection("email_verifications").doc(email);
    const { token, tokenHash } = newVerificationToken();
    // Transactional so parallel guesses cannot all read the same failure count and slip past the cap.
    const result = await db.runTransaction(async (t) => {
        const doc = await t.get(docRef);
        const outcome = evaluateCodeAttempt(doc.exists ? doc.data() : null, code, Date.now());
        if (outcome.action === 'delete') t.delete(docRef);
        if (outcome.action === 'verify') {
            t.update(docRef, {
                verified: true,
                verifiedAt: admin.firestore.FieldValue.serverTimestamp(),
                expiresAt: Date.now() + REGISTRATION_WINDOW_MS,
                failedAttempts: 0,
                tokenHash,
            });
        }
        // A re-entered code moves registration to the browser that entered it last.
        if (outcome.action === 'reissue') t.update(docRef, { tokenHash });
        if (outcome.action === 'increment') t.update(docRef, { failedAttempts: outcome.failedAttempts });
        return outcome;
    });

    if (!result.valid) return { valid: false, message: result.message };
    return { valid: true, verificationToken: token };
});

exports.validateInvitationCode = onCall({ cors: true }, async (request) => {
    const code = request.data?.code;
    // Kept as invalid-argument: deploy-portal.sh's anonymous probe expects a 400 for empty input.
    if (!code) throw new HttpsError("invalid-argument", "Code required");
    await checkRateLimit(request, 'validate_invitation', 5, 600);

    // Read-only since [SEC-03]: the lock happens in sendAuthCode, against an email.
    if (!isWellFormedCode(code)) throw new HttpsError("not-found", INVITE_ERROR);
    const snap = await db.doc(`invitation_codes/${code}`).get();
    if (!isRedeemable(snap.exists ? snap.data() : null)) throw new HttpsError("not-found", INVITE_ERROR);
    return { valid: true };
});

exports.sendPasswordResetLink = onCall({ cors: true, memory: "512MiB", secrets: emailSecretParams }, async (request) => {
    const email = normalizeEmail(request.data.email);
    if (!email) throw new HttpsError("invalid-argument", "A valid email address is required");

    await checkRateLimit(request, 'password_reset', 3, 600);

    const { user: gmailEmail, pass: gmailPassword } = emailCredentials();

    logger.info(`Password reset requested for ${email.substring(0, 3)}***. Config status: EMAIL_USER=${!!gmailEmail}, EMAIL_PASS=${!!gmailPassword}`);

    if (!gmailEmail || gmailEmail === "your-email@gmail.com" || !gmailPassword || gmailPassword === "your-app-password") {
        throw new HttpsError("failed-precondition", "Email service not configured.");
    }

    let resetLink;
    try {
        logger.info("Attempting Firebase Admin generatePasswordResetLink...");
        resetLink = await admin.auth().generatePasswordResetLink(email);
        logger.info("Reset link generated successfully");
    } catch (err) {
        logger.error("STEP 1 FAILED - Firebase Admin SDK:", {
            code: err.code,
            message: err.message,
            errorInfo: err.errorInfo,
            fullError: JSON.stringify(err),
        });
        // Always return success to prevent email enumeration
        return { success: true };
    }

    const htmlContent = `
      <div style="background-color: #0A0A0A; color: #F5F5F5; font-family: 'Arial', sans-serif; padding: 40px; text-align: center; border-radius: 12px; max-width: 600px; margin: 0 auto; border: 1px solid #2C2C2C;">
        <div style="margin-bottom: 40px;">
          <div style="font-size: 36px; font-weight: 900; font-style: italic; line-height: 1; letter-spacing: -1px; margin-bottom: 5px;">
            <span style="color: #DA291C;">LIGHTS</span> <span style="color: #FFFFFF;">OUT</span>
          </div>
          <div style="font-size: 14px; font-weight: 400; letter-spacing: 0.4em; color: #FFFFFF;">
            LEAGUE
          </div>
        </div>
        <div style="margin-bottom: 10px; font-size: 18px; font-weight: bold; color: #FFFFFF;">
          Password Reset Request
        </div>
        <div style="margin-bottom: 25px; font-size: 14px; color: #C0C0C0;">
          We received a request to reset the password for<br/>
          <span style="color: #FFFFFF; font-weight: bold;">${email}</span>
        </div>
        <div style="margin-bottom: 30px;">
          <a href="${resetLink}" 
             style="background-color: #DA291C; color: #FFFFFF; font-size: 16px; font-weight: bold; text-decoration: none; padding: 14px 40px; border-radius: 8px; display: inline-block; letter-spacing: 1px; box-shadow: 0 0 15px rgba(218, 41, 28, 0.3);">
            RESET PASSWORD
          </a>
        </div>
        <div style="font-size: 12px; color: #666666; margin-bottom: 15px;">
          This link expires in 1 hour.
        </div>
        <div style="font-size: 12px; color: #666666; border-top: 1px solid #333333; padding-top: 20px;">
          If you didn't request a password reset, you can safely ignore this email.<br/>
          Your password will remain unchanged.
        </div>
      </div>
    `;

    try {
        const transporter = nodemailer.createTransport({ 
            service: "gmail", 
            auth: { user: gmailEmail, pass: gmailPassword } 
        });

        logger.info("Attempting nodemailer sendMail...");
        await transporter.sendMail({
            from: `"Lights Out League" <${gmailEmail}>`,
            to: email,
            subject: "Reset Your Password — Lights Out League",
            html: htmlContent
        });
        logger.info("Email sent successfully");
    } catch (err) {
        logger.error("STEP 2 FAILED - Nodemailer SMTP:", {
            code: err.code,
            message: err.message,
            responseCode: err.responseCode,
            command: err.command,
        });
    }

    // Always return success to prevent email enumeration
    return { success: true };
});
