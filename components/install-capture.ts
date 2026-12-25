/** À poser dans la page avant React : le navigateur ne propose l'installation qu'une fois. */
export const CAPTURE_INSTALL = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.ryzelfitInstall=e;dispatchEvent(new Event("ryzelfit:installable"))})`;
