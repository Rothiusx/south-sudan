declare global {
  interface Window {
    $WowheadPower?: { refreshLinks: () => void };
    whTooltips?: Record<string, boolean>;
  }
}

const scriptUrl = "https://wow.zamimg.com/js/tooltips.js";

let isScheduled = false;

const refresh = () => {
  isScheduled = false;
  if (window.$WowheadPower) {
    window.$WowheadPower.refreshLinks();
    return;
  }
  if (!document.querySelector(`script[src="${scriptUrl}"]`)) {
    window.whTooltips = {
      colorLinks: true,
      iconizeLinks: true,
      renameLinks: false,
    };
    const script = document.createElement("script");
    script.src = scriptUrl;
    // It scans the page once on its own, but links may have changed since.
    script.addEventListener("load", refresh);
    document.head.append(script);
  }
};

/**
 * Adds icons, colours and tooltips to new item links. Wowhead's script only
 * looks at the page once, so call this for every link that appears. Many links
 * at once cause one scan. It loads after the page is ready, so everything
 * still works when it's blocked.
 */
export const refreshTooltips = () => {
  if (!isScheduled) {
    isScheduled = true;
    requestAnimationFrame(refresh);
  }
};
