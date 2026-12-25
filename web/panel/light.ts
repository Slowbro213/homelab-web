// Runs before anything is drawn, so nobody gets blinded at night.
try {
  const light = localStorage.getItem("light");
  if (light === "on" || light === "off") document.documentElement.dataset.light = light;
} catch { /* then it follows the system */ }
