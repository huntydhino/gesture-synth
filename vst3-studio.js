import { invoke, isTauri } from "@tauri-apps/api/core";

const importFileButton = document.getElementById("vst3ImportFile");
const importFolderButton = document.getElementById("vst3ImportFolder");
const startButton = document.getElementById("vst3Start");
const stopButton = document.getElementById("vst3Stop");
const removeButton = document.getElementById("vst3Remove");
const pluginPanel = document.getElementById("vst3Plugin");
const emptyState = document.getElementById("vst3Empty");
const pluginName = document.getElementById("vst3Name");
const pluginDetails = document.getElementById("vst3Details");
const parametersPanel = document.getElementById("vst3Parameters");
const status = document.getElementById("vst3Status");
const browserAudioButton = document.getElementById("pedalsStart");
const browserInput = document.getElementById("pedalsInput");

let selectedPath = null;
let isRunning = false;

function setStatus(message, isError = false) {
  status.textContent = message;
  status.dataset.state = isError ? "error" : "ready";
}

function showPlugin(plugin) {
  selectedPath = plugin.path;
  emptyState.hidden = true;
  pluginPanel.hidden = false;
  pluginName.textContent = plugin.name;
  pluginDetails.textContent = `${plugin.vendor} · ${plugin.category || "VST3"} · ${plugin.version || "unknown version"}`;
  parametersPanel.replaceChildren();

  plugin.parameters
    .filter((parameter) => !parameter.isReadOnly)
    .forEach((parameter) => {
      const label = document.createElement("label");
      label.className = "vst3-parameter";

      const name = document.createElement("span");
      name.textContent = parameter.name;

      const value = document.createElement("output");
      value.value = Number(parameter.value).toFixed(2);
      value.textContent = value.value;

      const input = document.createElement("input");
      input.type = "range";
      input.min = "0";
      input.max = "1";
      input.step = parameter.stepCount > 0 ? String(1 / parameter.stepCount) : "0.001";
      input.value = String(parameter.value);
      input.disabled = !isRunning;
      input.setAttribute("aria-label", parameter.name);
      input.addEventListener("input", async () => {
        value.value = Number(input.value).toFixed(2);
        value.textContent = value.value;
        try {
          await invoke("set_vst3_parameter", { id: parameter.id, value: Number(input.value) });
        } catch (error) {
          setStatus(`Could not change ${parameter.name}: ${error}`, true);
        }
      });

      label.append(name, value, input);
      parametersPanel.append(label);
    });

  startButton.disabled = isRunning;
  stopButton.disabled = !isRunning;
}

function setParametersEnabled(enabled) {
  parametersPanel.querySelectorAll("input").forEach((input) => {
    input.disabled = !enabled;
  });
}

async function stopAudio() {
  if (!isRunning) return;
  await invoke("stop_vst3");
  isRunning = false;
  setParametersEnabled(false);
  startButton.disabled = !selectedPath;
  stopButton.disabled = true;
  setStatus("VST3 insert stopped.");
}

async function importPlugin(kind) {
  try {
    if (isRunning) await stopAudio();
    const path = await invoke("choose_vst3_path", { kind });
    if (!path) return;

    importFileButton.disabled = true;
    importFolderButton.disabled = true;
    setStatus("Loading plug-in metadata…");
    const plugin = await invoke("inspect_vst3", { path });
    if (!plugin.audioInputs || !plugin.audioOutputs) {
      throw new Error("PedalFX accepts VST3 audio effects with at least one input and output bus.");
    }

    showPlugin(plugin);
    setStatus(`${plugin.name} added. Start audio when ready.`);
  } catch (error) {
    setStatus(`Could not import VST3 plug-in: ${error}`, true);
  } finally {
    importFileButton.disabled = !isTauri();
    importFolderButton.disabled = !isTauri();
  }
}

importFileButton.addEventListener("click", () => importPlugin("file"));
importFolderButton.addEventListener("click", () => importPlugin("folder"));

startButton.addEventListener("click", async () => {
  if (!selectedPath) return;
  startButton.disabled = true;
  importFileButton.disabled = true;
  importFolderButton.disabled = true;
  setStatus("Starting audio…");
  try {
    const plugin = await invoke("start_vst3", { path: selectedPath });
    isRunning = true;
    showPlugin(plugin);
    setParametersEnabled(true);
    setStatus(`${plugin.name} is processing live input. Headphones are recommended.`);
  } catch (error) {
    startButton.disabled = false;
    setStatus(`Could not start VST3 audio: ${error}`, true);
  } finally {
    importFileButton.disabled = false;
    importFolderButton.disabled = false;
  }
});

stopButton.addEventListener("click", async () => {
  stopButton.disabled = true;
  try {
    await stopAudio();
  } catch (error) {
    setStatus(`Could not stop VST3 audio: ${error}`, true);
    stopButton.disabled = false;
  }
});

removeButton.addEventListener("click", async () => {
  try {
    await stopAudio();
    selectedPath = null;
    pluginPanel.hidden = true;
    emptyState.hidden = false;
    parametersPanel.replaceChildren();
    startButton.disabled = true;
    setStatus("VST3 insert removed.");
  } catch (error) {
    setStatus(`Could not remove VST3 insert: ${error}`, true);
  }
});

if (isTauri()) {
  document.getElementById("pedalsView").classList.add("native-vst3-mode");
  browserAudioButton.disabled = true;
  browserInput.disabled = true;
  browserAudioButton.textContent = "Managed by VST3 Studio";
  document.getElementById("pedalsStatus").textContent =
    "Audio managed by VST3 Studio.";
  document.getElementById("pedalsEngineNote").textContent =
    "Default devices · Headphones recommended.";
} else {
  importFileButton.disabled = true;
  importFolderButton.disabled = true;
  startButton.disabled = true;
  setStatus("Desktop build required.");
}
