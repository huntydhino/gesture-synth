use serde::Serialize;
use std::{
    path::{Path, PathBuf},
    sync::mpsc::{self, Receiver, Sender},
    thread,
    time::Duration,
};
use tauri::{
    State,
    webview::{PermissionKind, PermissionResponse},
};
use vst3_host::{Plugin, playback::AudioHandle, simple};

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Vst3Parameter {
    id: u32,
    name: String,
    value: f64,
    step_count: i32,
    unit: String,
    is_read_only: bool,
    is_bypass: bool,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Vst3Plugin {
    path: String,
    name: String,
    vendor: String,
    version: String,
    category: String,
    audio_inputs: u32,
    audio_outputs: u32,
    has_gui: bool,
    parameters: Vec<Vst3Parameter>,
}

enum HostCommand {
    Start {
        path: PathBuf,
        response: Sender<Result<Vst3Plugin, String>>,
    },
    Stop {
        response: Sender<Result<(), String>>,
    },
    SetParameter {
        id: u32,
        value: f64,
        response: Sender<Result<(), String>>,
    },
}

struct HostState {
    commands: Sender<HostCommand>,
}

fn plugin_snapshot(path: &Path, plugin: &Plugin) -> Result<Vst3Plugin, String> {
    let info = plugin.info();
    let parameters = plugin
        .get_parameters()
        .map_err(|error| error.to_string())?
        .into_iter()
        .map(|parameter| Vst3Parameter {
            id: parameter.id,
            name: parameter.name,
            value: parameter.value,
            step_count: parameter.step_count,
            unit: parameter.unit,
            is_read_only: parameter.is_read_only,
            is_bypass: parameter.is_bypass,
        })
        .collect();

    Ok(Vst3Plugin {
        path: path.to_string_lossy().into_owned(),
        name: info.name.clone(),
        vendor: info.vendor.clone(),
        version: info.version.clone(),
        category: info.category.clone(),
        audio_inputs: info.audio_inputs,
        audio_outputs: info.audio_outputs,
        has_gui: info.has_gui,
        parameters,
    })
}

fn inspect_plugin(path: &Path) -> Result<Vst3Plugin, String> {
    if !path.exists()
        || !path
            .extension()
            .is_some_and(|extension| extension.eq_ignore_ascii_case("vst3"))
    {
        return Err("Choose an existing VST3 file or .vst3 bundle folder.".into());
    }

    let plugin = simple::load_plugin(path).map_err(|error| error.to_string())?;
    plugin_snapshot(path, &plugin)
}

fn run_audio_host(receiver: Receiver<HostCommand>) {
    let mut audio_handle: Option<AudioHandle> = None;

    while let Ok(command) = receiver.recv() {
        match command {
            HostCommand::Start { path, response } => {
                audio_handle = None;
                let result = (|| {
                    let plugin = simple::load_plugin(&path).map_err(|error| error.to_string())?;
                    let info = plugin.info();
                    if info.audio_inputs == 0 || info.audio_outputs == 0 {
                        return Err(
                            "This insert needs an audio effect with input and output buses.".into(),
                        );
                    }

                    let snapshot = plugin_snapshot(&path, &plugin)?;
                    let handle =
                        simple::play_with_input(plugin).map_err(|error| error.to_string())?;
                    audio_handle = Some(handle);
                    Ok(snapshot)
                })();
                let _ = response.send(result);
            }
            HostCommand::Stop { response } => {
                audio_handle = None;
                let _ = response.send(Ok(()));
            }
            HostCommand::SetParameter {
                id,
                value,
                response,
            } => {
                let result = if !value.is_finite() || !(0.0..=1.0).contains(&value) {
                    Err("VST3 parameter values must be between 0 and 1.".into())
                } else if let Some(handle) = &audio_handle {
                    if handle.set_parameter(id, value) {
                        Ok(())
                    } else {
                        Err("The audio engine could not queue this parameter change.".into())
                    }
                } else {
                    Err("Start the VST3 insert before changing its parameters.".into())
                };
                let _ = response.send(result);
            }
        }
    }
}

#[tauri::command]
fn choose_vst3_path(kind: String) -> Result<Option<String>, String> {
    let dialog = rfd::FileDialog::new().set_title("Choose a VST3 plug-in");
    let path = match kind.as_str() {
        "file" => dialog.add_filter("VST3 plug-in", &["vst3"]).pick_file(),
        "folder" => dialog.pick_folder(),
        _ => return Err("Unsupported VST3 selection type.".into()),
    };
    Ok(path.map(|path| path.to_string_lossy().into_owned()))
}

#[tauri::command]
fn inspect_vst3(path: String) -> Result<Vst3Plugin, String> {
    inspect_plugin(Path::new(&path))
}

#[tauri::command]
fn start_vst3(path: String, state: State<'_, HostState>) -> Result<Vst3Plugin, String> {
    let (response, result) = mpsc::channel();
    state
        .commands
        .send(HostCommand::Start {
            path: PathBuf::from(path),
            response,
        })
        .map_err(|error| error.to_string())?;
    result
        .recv_timeout(Duration::from_secs(30))
        .map_err(|error| error.to_string())?
}

#[tauri::command]
fn stop_vst3(state: State<'_, HostState>) -> Result<(), String> {
    let (response, result) = mpsc::channel();
    state
        .commands
        .send(HostCommand::Stop { response })
        .map_err(|error| error.to_string())?;
    result
        .recv_timeout(Duration::from_secs(5))
        .map_err(|error| error.to_string())?
}

#[tauri::command]
fn set_vst3_parameter(id: u32, value: f64, state: State<'_, HostState>) -> Result<(), String> {
    let (response, result) = mpsc::channel();
    state
        .commands
        .send(HostCommand::SetParameter {
            id,
            value,
            response,
        })
        .map_err(|error| error.to_string())?;
    result
        .recv_timeout(Duration::from_secs(5))
        .map_err(|error| error.to_string())?
}

pub fn run() {
    tauri::Builder::default()
        .on_permission_request(|_, kind| match kind {
            PermissionKind::Camera => PermissionResponse::Allow,
            _ => PermissionResponse::Default,
        })
        .manage({
            let (commands, receiver) = mpsc::channel();
            thread::Builder::new()
                .name("pedalfx-vst3-audio".into())
                .spawn(move || run_audio_host(receiver))
                .expect("could not start the VST3 audio host");
            HostState { commands }
        })
        .invoke_handler(tauri::generate_handler![
            choose_vst3_path,
            inspect_vst3,
            start_vst3,
            stop_vst3,
            set_vst3_parameter
        ])
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}
