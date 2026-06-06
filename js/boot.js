(function () {
  var k = "chefnet_theme_v1",
    t;
  try {
    t = localStorage.getItem(k);
  } catch (e) {}
  if (t !== "dark" && t !== "light") t = "light";
  document.documentElement.setAttribute("data-theme", t);
  document.documentElement.style.colorScheme = t;
})();
