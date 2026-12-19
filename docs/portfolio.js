const tabs = [...document.querySelectorAll(".flow-tab")];
const panel = document.querySelector("#flow-panel");
const image = document.querySelector("#preview-image");
const label = document.querySelector("#preview-label");
const previews = [
  { name: "01 / 导入商品图", file: "mobile-home.png", alt: "见价商品图和购物截图导入首页", height: 664 },
  { name: "02 / 校正品类", file: "mobile-confirm.png", alt: "商品类型选择弹窗，支持框选和修改品类", height: 740 },
  { name: "03 / 查看候选", file: "mobile-results.png", alt: "耳机相似款参考价、平台入口和核对提示", height: 740 }
];

function activate(index, moveFocus = false) {
  if (!tabs[index]) return;
  tabs.forEach((tab, i) => {
    tab.setAttribute("aria-selected", String(i === index));
    tab.tabIndex = i === index ? 0 : -1;
  });
  const preview = previews[index];
  label.textContent = preview.name;
  panel.setAttribute("aria-labelledby", tabs[index].id);
  image.classList.remove("swap");
  image.src = "images/" + preview.file;
  image.alt = preview.alt;
  image.height = preview.height;
  requestAnimationFrame(() => image.classList.add("swap"));
  if (moveFocus) tabs[index].focus();
}

tabs.forEach((tab, index) => {
  tab.addEventListener("click", () => activate(index));
  tab.addEventListener("keydown", event => {
    let next = index;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowUp" || event.key === "ArrowLeft") next = (index + tabs.length - 1) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    else return;
    event.preventDefault();
    activate(next, true);
  });
});

for (const item of previews.slice(1)) {
  const preload = new Image();
  preload.src = "images/" + item.file;
}

const chart = document.querySelector(".comparison-chart");
if (chart && "IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) {
      chart.classList.add("chart-visible");
      observer.disconnect();
    }
  }, { threshold: 0.35 });
  observer.observe(chart);
}
