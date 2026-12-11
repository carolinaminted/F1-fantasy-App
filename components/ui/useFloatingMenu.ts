import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface FloatingMenuPlacement {
    anchor: DOMRect;
    host: Element;
    zIndex: number | undefined;
}

/**
 * A floating glass menu, portalled out of every glass ancestor. In Chrome a backdrop-filter inside a
 * backdrop-filtered element gets none of that element's content, so a menu left inside a tile, the rail
 * or a modal shows what lies beneath it sharp. Render the open menu with createPortal into
 * `placement.host` (the app root, `data-menu-host`), `fixed` and placed from `placement.anchor`.
 */
export const useFloatingMenu = <T extends HTMLElement>() => {
    const [placement, setPlacement] = useState<FloatingMenuPlacement | null>(null);
    const [fromKeyboard, setFromKeyboard] = useState(false);
    const triggerRef = useRef<T>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    const close = useCallback(() => setPlacement(null), []);

    const toggle = (e: React.MouseEvent) => {
        const trigger = triggerRef.current;
        if (placement || !trigger) {
            setPlacement(null);
            return;
        }
        const host = trigger.closest('[data-menu-host]') ?? document.body;
        // Out of its ancestors' stacking contexts, the menu takes their highest z-index, so it still
        // paints above a modal it opened in and below one that opens over it.
        let zIndex: number | undefined;
        for (let el = trigger.parentElement; el && el !== host; el = el.parentElement) {
            const z = parseInt(getComputedStyle(el).zIndex, 10);
            if (!Number.isNaN(z)) zIndex = Math.max(zIndex ?? z, z);
        }
        // A click from Enter or Space has no click count.
        setFromKeyboard(e.detail === 0);
        setPlacement({ anchor: trigger.getBoundingClientRect(), host, zIndex });
    };

    useEffect(() => {
        if (!placement) return;
        if (fromKeyboard) {
            menuRef.current
                ?.querySelector<HTMLElement>('button:not(:disabled), [href], [tabindex]:not([tabindex="-1"])')
                ?.focus({ preventScroll: true });
        }
        const onPointerDown = (e: MouseEvent) => {
            const target = e.target as Node;
            if (!triggerRef.current?.contains(target) && !menuRef.current?.contains(target)) setPlacement(null);
        };
        // Captured on window and stopped, so the Escape that closes the menu does not also close the
        // Modal or Drawer it opened in (they listen on document).
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            e.stopPropagation();
            setPlacement(null);
            triggerRef.current?.focus();
        };
        // The menu is fixed where its trigger was: any scroll but its own list's would leave it behind,
        // and a resize can hide the trigger (the rail below md).
        const onScroll = (e: Event) => {
            if (!menuRef.current?.contains(e.target as Node)) setPlacement(null);
        };
        const onResize = () => setPlacement(null);
        document.addEventListener('mousedown', onPointerDown);
        window.addEventListener('keydown', onKeyDown, true);
        document.addEventListener('scroll', onScroll, true);
        window.addEventListener('resize', onResize);
        return () => {
            document.removeEventListener('mousedown', onPointerDown);
            window.removeEventListener('keydown', onKeyDown, true);
            document.removeEventListener('scroll', onScroll, true);
            window.removeEventListener('resize', onResize);
        };
    }, [placement, fromKeyboard]);

    return { placement, isOpen: placement !== null, toggle, close, triggerRef, menuRef };
};
