export function createNavigation({
  scenes,
  pageButtons,
  previousButton,
  nextButton,
  onSceneChange = () => {},
}) {
  const state = {
    currentScene: 0,
    visitedScenes: new Set([0]),
  };
  const sceneCount = scenes.length;

  function buildButtons() {
    pageButtons.innerHTML = "";
    const visited = Array.from(state.visitedScenes).sort((a, b) => a - b);
    for (let i = 0; i < visited.length; i += 1) {
      const sceneIndex = visited[i];
      const button = document.createElement("button");
      button.textContent = sceneIndex + 1;
      button.setAttribute("aria-label", scenes[sceneIndex].dataset.sceneLabel);
      if (sceneIndex === state.currentScene) button.setAttribute("aria-current", "step");
      button.className = sceneIndex === state.currentScene ? "is-active" : "";
      button.setAttribute("data-scene-index", sceneIndex);
      button.addEventListener("click", () => goToScene(sceneIndex));
      pageButtons.appendChild(button);
    }
    updateNavigation();
  }

  function updateNavigation() {
    previousButton.disabled = state.currentScene === 0;
    nextButton.disabled = state.currentScene === sceneCount - 1;

    const visited = Array.from(state.visitedScenes).sort((a, b) => a - b);
    const firstVisit = visited.length === 1;

    pageButtons.classList.toggle("hidden", firstVisit);
    previousButton.classList.toggle("hidden", firstVisit);

    if (!firstVisit) {
      document.querySelectorAll(".scene-carousel-pages button").forEach((button, index) => {
        const sceneIndex = visited[index];
        button.classList.toggle("is-active", sceneIndex === state.currentScene);
      });
    }
  }

  function goToScene(index) {
    if (index < 0 || index >= sceneCount || index === state.currentScene) return;

    state.visitedScenes.add(index);

    const previousScene = scenes[state.currentScene];
    const nextScene = scenes[index];
    const direction = index > state.currentScene ? "forward" : "backward";

    previousScene.classList.remove("is-entering-forward", "is-entering-backward");
    previousScene.classList.add(`is-exiting-${direction}`);
    setTimeout(() => {
      previousScene.classList.remove("is-visible", "is-exiting-forward", "is-exiting-backward", "is-active");
      state.currentScene = index;
      nextScene.classList.remove("is-exiting-forward", "is-exiting-backward");
      nextScene.classList.add("is-visible", `is-entering-${direction}`);

      buildButtons();
      nextScene.querySelector("h2").focus({ preventScroll: true });
      onSceneChange(state.currentScene, nextScene);

      setTimeout(() => {
        nextScene.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);

      setTimeout(() => {
        nextScene.classList.remove("is-entering-forward", "is-entering-backward");
      }, 420);
    }, 280);
  }

  previousButton.addEventListener("click", () => goToScene(state.currentScene - 1));
  nextButton.addEventListener("click", () => goToScene(state.currentScene + 1));

  document.addEventListener("keydown", (event) => {
    if (event.target.closest("select")) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      goToScene(state.currentScene - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      goToScene(state.currentScene + 1);
    }
  });

  function showFirstScene() {
    buildButtons();
    scenes[0].classList.add("is-visible");
    scenes[0].classList.add("is-active");
    onSceneChange(state.currentScene, scenes[0]);
  }

  return {
    state,
    buildButtons,
    updateNavigation,
    goToScene,
    showFirstScene,
  };
}
