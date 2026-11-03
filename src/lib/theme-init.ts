import { themeFavicons } from "./theme-favicons";

/** Render this in the document head before the app hydrates. */
export const themeInitializationScript = `(()=>{var icons=${JSON.stringify(themeFavicons)};var theme="light";try{var stored=localStorage.getItem("glimb:theme");if(stored==="dark")theme="dark";else if(stored!==null&&stored!=="light")localStorage.removeItem("glimb:theme");}catch{}document.documentElement.dataset.theme=theme;document.documentElement.style.colorScheme=theme;var icon=document.getElementById("theme-favicon");if(!icon){icon=document.createElement("link");icon.id="theme-favicon";icon.rel="icon";icon.type="image/png";icon.sizes="32x32";document.head.appendChild(icon);}icon.dataset.dark=icons.dark;icon.dataset.light=icons.light;icon.href=icons[theme];})();`;
