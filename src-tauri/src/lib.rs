use serde::Serialize;
use std::{
    fs, io,
    path::{Path, PathBuf},
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
        mpsc::{self, Receiver, Sender},
    },
    thread,
    time::{Duration, Instant},
};
use tauri::{
    AppHandle, Emitter, State,
    webview::{PermissionKind, PermissionResponse},
};
use vst3_host::{Plugin, playback::AudioHandle, simple};

#[cfg(target_os = "linux")]
use evdev::{AbsoluteAxisCode, Device, EventType, InputEvent, KeyCode};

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
    wii_guitar: WiiGuitarRuntime,
}

#[derive(Default)]
struct WiiGuitarRuntime {
    #[cfg(target_os = "linux")]
    worker: Mutex<Option<(Arc<AtomicBool>, thread::JoinHandle<()>)>>,
}

#[derive(Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
struct WiiGuitarInput {
    connected: bool,
    frets: [bool; 5],
    strum_up: bool,
    strum_down: bool,
    start: bool,
    select: bool,
    axes: [f32; 3],
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct WiiGuitarDeviceInfo {
    path: String,
    name: String,
}

#[cfg(target_os = "linux")]
#[derive(Clone, Copy)]
struct AxisRange {
    minimum: i32,
    maximum: i32,
}

#[cfg(target_os = "linux")]
fn normalize_centered_axis(value: i32, range: AxisRange) -> f32 {
    if range.maximum <= range.minimum {
        return 0.0;
    }
    let midpoint = (range.minimum + range.maximum) as f32 / 2.0;
    let normalized = if value as f32 >= midpoint {
        (value as f32 - midpoint) / (range.maximum as f32 - midpoint)
    } else {
        (value as f32 - midpoint) / (midpoint - range.minimum as f32)
    };
    normalized.clamp(-1.0, 1.0)
}

#[cfg(target_os = "linux")]
fn normalize_unipolar_axis(value: i32, range: AxisRange) -> f32 {
    if range.maximum <= range.minimum {
        return 0.0;
    }
    ((value - range.minimum) as f32 / (range.maximum - range.minimum) as f32).clamp(0.0, 1.0)
}

#[cfg(target_os = "linux")]
fn read_wii_guitar(path: &Path) -> Result<(Device, String, [AxisRange; 3]), String> {
    let device = Device::open(path).map_err(|error| {
        format!(
            "Could not read {}: {error}. Allow your user to read this input device.",
            path.display()
        )
    })?;
    let name = device.name().unwrap_or("Wii guitar").to_owned();
    if !name.to_lowercase().contains("guitar") {
        return Err(format!(
            "{} is not a Wii guitar input device.",
            path.display()
        ));
    }

    let required_keys = [
        KeyCode::BTN_1,
        KeyCode::BTN_2,
        KeyCode::BTN_3,
        KeyCode::BTN_4,
        KeyCode::BTN_5,
        KeyCode::BTN_SELECT,
        KeyCode::BTN_START,
        KeyCode::BTN_DPAD_UP,
        KeyCode::BTN_DPAD_DOWN,
    ];
    let keys = device
        .supported_keys()
        .ok_or_else(|| format!("{} does not expose Wii guitar buttons.", path.display()))?;
    if required_keys.iter().any(|key| !keys.contains(*key)) {
        return Err(format!(
            "{} is missing one or more required Wii guitar buttons.",
            path.display()
        ));
    }

    let required_axes = [
        AbsoluteAxisCode::ABS_X,
        AbsoluteAxisCode::ABS_Y,
        AbsoluteAxisCode::ABS_HAT1X,
    ];
    let axes = device
        .supported_absolute_axes()
        .ok_or_else(|| format!("{} does not expose Wii guitar axes.", path.display()))?;
    if required_axes.iter().any(|axis| !axes.contains(*axis)) {
        return Err(format!(
            "{} is missing one or more required Wii guitar axes.",
            path.display()
        ));
    }

    let axis_info = device
        .get_absinfo()
        .map_err(|error| format!("Could not read Wii guitar axis ranges: {error}"))?
        .map(|(axis, info)| (axis.0, info))
        .collect::<std::collections::HashMap<_, _>>();
    let range = |axis: AbsoluteAxisCode| {
        axis_info
            .get(&axis.0)
            .map(|info| AxisRange {
                minimum: info.minimum(),
                maximum: info.maximum(),
            })
            .ok_or_else(|| format!("Could not read the Wii guitar {} range.", axis.0))
    };
    let ranges = [
        range(AbsoluteAxisCode::ABS_X)?,
        range(AbsoluteAxisCode::ABS_Y)?,
        range(AbsoluteAxisCode::ABS_HAT1X)?,
    ];
    Ok((device, name, ranges))
}

#[cfg(target_os = "linux")]
fn find_wii_guitars() -> Result<Vec<WiiGuitarDeviceInfo>, String> {
    let input_entries = fs::read_dir("/sys/class/input")
        .map_err(|error| format!("Could not inspect Linux input devices: {error}"))?;
    let mut devices = Vec::new();
    for entry in input_entries.flatten() {
        let event_name = entry.file_name();
        if !event_name.to_string_lossy().starts_with("event") {
            continue;
        }
        let Ok(name) = fs::read_to_string(entry.path().join("device/name")) else {
            continue;
        };
        let name = name.trim();
        if !name.to_lowercase().contains("wii remote guitar") {
            continue;
        }
        let path = Path::new("/dev/input").join(&event_name);
        let (_, device_name, _) = read_wii_guitar(&path)?;
        devices.push(WiiGuitarDeviceInfo {
            path: path.to_string_lossy().into_owned(),
            name: device_name,
        });
    }
    devices.sort_by(|left, right| left.path.cmp(&right.path));
    Ok(devices)
}

#[cfg(target_os = "linux")]
fn initial_wii_guitar_input(
    device: &Device,
    ranges: [AxisRange; 3],
) -> Result<WiiGuitarInput, String> {
    let keys = device
        .get_key_state()
        .map_err(|error| format!("Could not read Wii guitar button state: {error}"))?;
    let axes = device
        .get_absinfo()
        .map_err(|error| format!("Could not read Wii guitar axis state: {error}"))?
        .map(|(axis, info)| (axis.0, info.value()))
        .collect::<std::collections::HashMap<_, _>>();
    let axis_value = |axis: AbsoluteAxisCode| {
        axes.get(&axis.0)
            .copied()
            .ok_or_else(|| format!("Could not read the Wii guitar axis {}.", axis.0))
    };

    Ok(WiiGuitarInput {
        connected: true,
        frets: [
            keys.contains(KeyCode::BTN_1),
            keys.contains(KeyCode::BTN_2),
            keys.contains(KeyCode::BTN_3),
            keys.contains(KeyCode::BTN_4),
            keys.contains(KeyCode::BTN_5),
        ],
        strum_up: keys.contains(KeyCode::BTN_DPAD_UP),
        strum_down: keys.contains(KeyCode::BTN_DPAD_DOWN),
        start: keys.contains(KeyCode::BTN_START),
        select: keys.contains(KeyCode::BTN_SELECT),
        axes: [
            normalize_centered_axis(axis_value(AbsoluteAxisCode::ABS_X)?, ranges[0]),
            normalize_centered_axis(axis_value(AbsoluteAxisCode::ABS_Y)?, ranges[1]),
            normalize_unipolar_axis(axis_value(AbsoluteAxisCode::ABS_HAT1X)?, ranges[2]),
        ],
    })
}

#[cfg(target_os = "linux")]
fn apply_wii_guitar_event(input: &mut WiiGuitarInput, event: InputEvent, ranges: [AxisRange; 3]) {
    let pressed = event.value() != 0;
    if event.event_type() == EventType::KEY {
        match event.code() {
            257..=261 => input.frets[(event.code() - 257) as usize] = pressed,
            314 => input.select = pressed,
            315 => input.start = pressed,
            544 => input.strum_up = pressed,
            545 => input.strum_down = pressed,
            _ => {}
        }
    } else if event.event_type() == EventType::ABSOLUTE {
        match event.code() {
            0 => input.axes[0] = normalize_centered_axis(event.value(), ranges[0]),
            1 => input.axes[1] = normalize_centered_axis(event.value(), ranges[1]),
            18 => input.axes[2] = normalize_unipolar_axis(event.value(), ranges[2]),
            _ => {}
        }
    }
}

#[cfg(all(test, target_os = "linux"))]
mod wii_guitar_tests {
    use super::*;

    #[test]
    fn maps_evdev_fret_and_strum_codes() {
        let mut input = WiiGuitarInput::default();
        let ranges = [
            AxisRange {
                minimum: -28,
                maximum: 30,
            },
            AxisRange {
                minimum: -28,
                maximum: 28,
            },
            AxisRange {
                minimum: 0,
                maximum: 10,
            },
        ];
        apply_wii_guitar_event(
            &mut input,
            InputEvent::new(EventType::KEY.0, 257, 1),
            ranges,
        );
        apply_wii_guitar_event(
            &mut input,
            InputEvent::new(EventType::KEY.0, 544, 1),
            ranges,
        );
        apply_wii_guitar_event(
            &mut input,
            InputEvent::new(EventType::KEY.0, 545, 1),
            ranges,
        );
        apply_wii_guitar_event(
            &mut input,
            InputEvent::new(EventType::KEY.0, 314, 1),
            ranges,
        );
        apply_wii_guitar_event(
            &mut input,
            InputEvent::new(EventType::KEY.0, 315, 1),
            ranges,
        );
        assert!(input.frets[0]);
        assert!(input.strum_up);
        assert!(input.strum_down);
        assert!(input.select);
        assert!(input.start);
    }

    #[test]
    fn normalizes_reported_axis_ranges() {
        let ranges = [
            AxisRange {
                minimum: -28,
                maximum: 30,
            },
            AxisRange {
                minimum: -28,
                maximum: 28,
            },
            AxisRange {
                minimum: 0,
                maximum: 10,
            },
        ];
        assert_eq!(normalize_centered_axis(-28, ranges[0]), -1.0);
        assert_eq!(normalize_centered_axis(30, ranges[0]), 1.0);
        assert_eq!(normalize_unipolar_axis(0, ranges[2]), 0.0);
        assert_eq!(normalize_unipolar_axis(10, ranges[2]), 1.0);
    }

    #[test]
    fn discovers_the_connected_wii_guitar_evdev_node() {
        let entries = fs::read_dir("/sys/class/input").unwrap();
        let guitar_is_present = entries.flatten().any(|entry| {
            entry.file_name().to_string_lossy().starts_with("event")
                && fs::read_to_string(entry.path().join("device/name"))
                    .is_ok_and(|name| name.to_lowercase().contains("wii remote guitar"))
        });
        if guitar_is_present {
            assert!(!find_wii_guitars().unwrap().is_empty());
        }
    }
}

#[cfg(target_os = "linux")]
fn run_wii_guitar_reader(
    app: AppHandle,
    mut device: Device,
    mut input: WiiGuitarInput,
    ranges: [AxisRange; 3],
    stop: Arc<AtomicBool>,
) {
    let _ = app.emit("wiiguitar-input", input.clone());
    let mut last_emit = Instant::now();
    while !stop.load(Ordering::Relaxed) {
        let mut changed = false;
        let read_result = match device.fetch_events() {
            Ok(events) => {
                for event in events {
                    apply_wii_guitar_event(&mut input, event, ranges);
                    changed = true;
                }
                Ok(())
            }
            Err(error) => Err(error),
        };
        match read_result {
            Ok(()) => {}
            Err(error) if error.kind() == io::ErrorKind::WouldBlock => {}
            Err(error) => {
                log::error!("Wii guitar input stopped: {error}");
                input.connected = false;
                let _ = app.emit("wiiguitar-input", input);
                return;
            }
        }
        if changed || last_emit.elapsed() >= Duration::from_millis(25) {
            let _ = app.emit("wiiguitar-input", input.clone());
            last_emit = Instant::now();
        }
        if !changed {
            thread::sleep(Duration::from_millis(4));
        }
    }
    input.connected = false;
    let _ = app.emit("wiiguitar-input", input);
}

impl WiiGuitarRuntime {
    #[cfg(target_os = "linux")]
    fn stop(&self) -> Result<(), String> {
        let worker = self
            .worker
            .lock()
            .map_err(|error| format!("Could not lock Wii guitar input state: {error}"))?
            .take();
        if let Some((stop, thread)) = worker {
            stop.store(true, Ordering::Relaxed);
            thread
                .join()
                .map_err(|_| "The Wii guitar input thread stopped unexpectedly.".to_owned())?;
        }
        Ok(())
    }

    #[cfg(not(target_os = "linux"))]
    fn stop(&self) -> Result<(), String> {
        Ok(())
    }
}

impl Drop for WiiGuitarRuntime {
    fn drop(&mut self) {
        #[cfg(target_os = "linux")]
        if let Ok(worker) = self.worker.get_mut() {
            if let Some((stop, thread)) = worker.take() {
                stop.store(true, Ordering::Relaxed);
                let _ = thread.join();
            }
        }
    }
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

#[tauri::command]
fn list_wii_guitars() -> Result<Vec<WiiGuitarDeviceInfo>, String> {
    #[cfg(target_os = "linux")]
    {
        find_wii_guitars()
    }
    #[cfg(not(target_os = "linux"))]
    {
        Ok(Vec::new())
    }
}

#[tauri::command]
fn start_wii_guitar(
    path: String,
    app: AppHandle,
    state: State<'_, HostState>,
) -> Result<String, String> {
    #[cfg(target_os = "linux")]
    {
        state.wii_guitar.stop()?;
        let candidate = Path::new(&path);
        if !find_wii_guitars()?.iter().any(|device| device.path == path) {
            return Err(
                "The selected Wii guitar is no longer available. Refresh the device list.".into(),
            );
        }
        let (device, name, ranges) = read_wii_guitar(candidate)?;
        let input = initial_wii_guitar_input(&device, ranges)?;
        device
            .set_nonblocking(true)
            .map_err(|error| format!("Could not start Wii guitar input: {error}"))?;

        let stop = Arc::new(AtomicBool::new(false));
        let thread_stop = Arc::clone(&stop);
        let reader = thread::Builder::new()
            .name("wiiguitar-input".into())
            .spawn(move || run_wii_guitar_reader(app, device, input, ranges, thread_stop))
            .map_err(|error| format!("Could not start Wii guitar input: {error}"))?;
        *state
            .wii_guitar
            .worker
            .lock()
            .map_err(|error| format!("Could not lock Wii guitar input state: {error}"))? =
            Some((stop, reader));
        Ok(name)
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = (path, app, state);
        Err("Direct Wii guitar input is only available in the Linux desktop app.".into())
    }
}

#[tauri::command]
fn stop_wii_guitar(state: State<'_, HostState>) -> Result<(), String> {
    state.wii_guitar.stop()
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
            HostState {
                commands,
                wii_guitar: WiiGuitarRuntime::default(),
            }
        })
        .invoke_handler(tauri::generate_handler![
            choose_vst3_path,
            inspect_vst3,
            start_vst3,
            stop_vst3,
            set_vst3_parameter,
            list_wii_guitars,
            start_wii_guitar,
            stop_wii_guitar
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
