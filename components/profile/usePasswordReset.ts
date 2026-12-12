import { useState } from 'react';
import { sendApiPasswordReset } from '../../services/apiService.ts';
import { getCallable } from '../../services/callableService.ts';
import { useToast } from '../../contexts/ToastContext.tsx';

/**
 * Sends the member a password-reset link. Moved out of the old Manage Account dropdown with its
 * callable and its 60-second cooldown unchanged; the outcome is a toast, so it takes no room on the page.
 */
export const usePasswordReset = (email: string) => {
  const { showToast } = useToast();
  const [isResetting, setIsResetting] = useState(false);
  const [cooldown, setCooldown] = useState(false);

  const reset = async () => {
    if (cooldown || isResetting) return;
    setIsResetting(true);
    try {
      const apiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();
      if (apiBaseUrl) {
        await sendApiPasswordReset(apiBaseUrl, email);
      } else {
        const sendResetLink = getCallable('sendPasswordResetLink');
        await sendResetLink({ email });
      }
      showToast(`Password reset link sent to ${email}`, 'success');
      setCooldown(true);
      setTimeout(() => setCooldown(false), 60000);
    } catch (err: any) {
      console.error('Password reset error:', err);
      const rateLimited = err.code === 'functions/resource-exhausted'
        || err.code === 'resource-exhausted'
        || err.code === 'rate_limited';
      showToast(rateLimited ? 'Too many attempts. Please wait a few minutes.' : 'Failed to send reset email. Please try again later.', 'error');
    } finally {
      setIsResetting(false);
    }
  };

  return { reset, isResetting, cooldown };
};
