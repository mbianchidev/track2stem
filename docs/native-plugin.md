# Native DAW plugin

[Documentation index](README.md) | [Usage](usage.md) | [Development](development.md)

Track2stem has independent **VST3** and **Audio Unit v2** targets for **macOS Apple Silicon**. The first workflow is offline file import, background separation and stem export. It does not capture DAW input, create DAW tracks automatically, or perform low-latency separation. The audited binary deployment floor is macOS 14.0; host workflow evidence currently covers macOS 26.6 only.

The audio callback is a zero-latency pass-through. Inference, decoding, conversion, HTTP communication and file writes run outside that callback, in an automatically launched, bundled CPU worker. No browser, Docker, separately installed Python, or manually started server is required after installation.

## Install a package

Native packages are ad-hoc signed, not Apple-notarized. Build from the repository using the instructions below, or use a release artifact whose origin and SHA-256 checksum you have verified. Automatic tag publishing is currently disabled; the [release workflow](#release-workflow) requires explicit manual action. Never disable Gatekeeper globally or bypass a malware warning.

1. Extract the complete `Track2stem-VERSION-macos-arm64.zip` release, or its timestamped development equivalent, preserving symlinks.
2. Quit the DAW, then run `Install.command` from the extracted folder.
3. Open the DAW and scan for **Track2stem**. Choose VST3 or AU, not both in the same insert.
4. Open its editor, select an authorized audio file, choose separation settings, and process it. First use of a model downloads its weights; audio stays local.
5. Use the stem download controls to choose an export destination through the native save dialog. Missing cached audio, cancelled dialogs and failed writes are reported in the editor; an HTTP error is never presented as a successful audio export.

The installer refuses existing installations rather than overwriting them. For an update, quit the DAW and move the previous plugin bundles and `Runtime` directory aside before installing again. Keep `Data` and model caches if their processed audio is still referenced by projects.

| Product | Per-user destination |
|---------|----------------------|
| VST3 | `~/Library/Audio/Plug-Ins/VST3/Track2stem.vst3` |
| AUv2 | `~/Library/Audio/Plug-Ins/Components/Track2stem.component` |
| Shared worker | `~/Library/Application Support/Track2stem/Runtime/track2stem-worker` |
| Processed audio | `~/Library/Application Support/Track2stem/Data/outputs/` |
| Model cache | `~/Library/Caches/Track2stem/models/` |

No system-wide plugin folder is modified. Installation preserves existing audio/model data and rolls back only newly created product directories if a copy fails. The packages use ad-hoc signatures, not Developer ID signatures or Apple notarization.

## Project save and recovery

The plugin stores a versioned settings and job-reference snapshot in the DAW's opaque plugin state. This is separate from browser localStorage. It includes separation settings, enabled practice tools, recent/current job metadata, and mix gains. Large note/lyric arrays are not copied into history; the worker retains the actual artifacts. **Save the DAW project explicitly.**

Audio and model weights are not embedded in the DAW project. Reopening resolves job IDs against the local data directory and uses the latest stored render for each job. Selected input files and interrupted inference are not resumed automatically. Missing processed files produce an actionable error asking for another import; missing uncached models require provisioning before offline use.

Keep the data directory when moving between plugin versions. Export stems separately before moving a project to another machine. Render versions are retained to preserve in-flight downloads; there is no automatic expiration. Removing browser/DAW history does not delete audio.

Cancelling is cooperative between model windows and during conversion. Closing only the editor leaves its background job running. Removing the plugin stops its owned worker process group; an unresponsive worker is terminated after a bounded grace period. The worker also watches its owning host and stops if that parent disappears. Forced termination can leave an incomplete cache directory, but it never marks that job completed or removes a caller-owned source file.

## Support and evidence

| Target | Current evidence |
|--------|------------------|
| macOS 26.6, arm64, Studio Duo 1.7.6, VST3, trusted-in-process/native editor | The real StudioAudioEngine runs software playback with the real insert, imports and separates generated audio, exports while playing and paused, saves/reopens a `.studioduo` project through PluginStateStore, and exercises failed input, missing audio, cancellation, worker crash/restart and teardown. |
| macOS 26.6, arm64, Studio Duo 1.7.6, AUv2, trusted-in-process/native editor | The same complete host workflow uses process-local AU registration, without changing the user's plugin catalog. |
| Packaged local worker | Real synthetic inference verifies six PCM16 WAV stems, FLAC lead/backing vocals plus instrumental, 320-kbps MP3 isolation/backing, practice artifacts and remixing. |
| Package installation | The ZIP checksum, dependency sources/notices, signatures and installed CPU runtime are checked in an isolated temporary home with a minimal system-only PATH. Reinstallation is refused and synthetic existing data/model-cache markers are preserved. |
| Offscreen native editor | The real AU editor launches its bundled worker, imports generated audio, exports through the native adapter, reports missing files and cancellation/write errors, cancels processing, saves/reopens project state, and survives an injected worker crash while rendering unchanged synthetic audio. Only the OS save-dialog selection is replaced by a test double; no user workspace or audio device is opened. |
| Other DAWs, Intel macOS, Windows, Linux-native plugins, Apple App Sandbox | Not qualified or supported by this initial target. Web deployment remains separate. |

These are automated checks, not certification of every vendor mode, physical audio deadline, accessibility workflow, or long-running session. Playback is rendered through the actual host engine without an audio device or user project. Sandboxed host modes are not qualified. `BuildInfo.json` records the runtime's actual deployment targets and absence of machine-local library references. A macOS 14.0 deployment target is not evidence that older hosts have been qualified.

Studio Duo's generic extended-effect probe retains `qualificationStatus: not-qualified`: it requires a continuous automatable control and stops at that precondition for this offline utility, which exposes only host bypass. It is not weakened or reported as passing. The dedicated workflow instead uses the pinned real host engine, editor and project/state implementation with an offscreen native-specific test entrypoint.

## Build independently of the web stack

Use native Apple Silicon, Python 3.14, Node.js 26.12.1, Xcode Command Line Tools, CMake, Make, and pkg-config. Install Ninja for the isolated Studio Duo qualification build; it avoids nested Make jobserver fallback. The Go service and Docker are not build prerequisites.

```bash
bash plugin/build.sh
```

The script provisions checksum-pinned standalone Python 3.14.9 into the build directory, installs declared dependencies in its isolated runtime environment, builds an LGPL-only FFmpeg/LAME stack, compiles PyAV against those libraries, freezes the Python worker, builds the shared React UI with local fonts, compiles the VST3/AU wrappers, and writes a timestamped ZIP plus SHA-256 file under `plugin/dist/`. It does not install plugins or publish a release.

Builds fetch pinned iPlug2 and VST3 SDK revisions into the ignored build directory. Automatic SDK deployment into the user's Library is disabled. Checked-in dependency patches fix WebView navigation/export behavior, AU UTF-8 context-name allocation, VST integer conversion bounds, codec undefined shifts and feature-disabled C compilation. Codec source archives, applied patches and rebuild scripts accompany packages. A Mach-O audit rejects machine-local library references and records the deployment floor. Model weights are not bundled.

macOS pins `torch==2.15.0` in [processor requirements](../processor/requirements.txt): 2.16.0 failed `hdemucs_mmi` CPU inference on the Apple Silicon CI runner with `could not create a primitive` (checked 2026-12-19). Before raising the pin, require the native workflow to pass with the newer release.

Freezing collects inference dependencies and package data rather than importing optional training/export datasets. Torch's required Dynamo/Inductor dependency graph is retained. The macOS CPU hook declares foreign Linux/Windows/GPU libraries outside the target; the pinned freezer patch respects those explicit exclusions before attempting ctypes resolution. Unexpected missing libraries and compiler diagnostics are not globally silenced.

The frozen entrypoint dispatches multiprocessing/resource-tracker children before application argument parsing. Bundled FFmpeg includes the MOV muxer option table required by yt-dlp's common `-movflags` postprocessing arguments, including when its requested output is WAV. An explicit authorized synthetic live import can be checked with `check-worker.py --youtube-url URL --youtube-seconds SECONDS` in addition to its normal worker/UI/model/output arguments.

For focused wrapper development:

```bash
cd frontend
npm ci
npm run build -- --base=./ --outDir ../plugin/build/web --emptyOutDir
cd ..
cmake -S plugin -B plugin/build -DCMAKE_BUILD_TYPE=Release
cmake --build plugin/build --target Track2stem-vst3 Track2stem-au --parallel 4
```

For a real frozen-worker check, provide an existing model cache or permit first-use downloads, and a new evidence directory:

```bash
python3.14 plugin/tests/check-worker.py \
  --worker "$PWD/plugin/build/runtime-dist/track2stem-worker/track2stem-worker" \
  --models "$HOME/Library/Caches/Track2stem/models" \
  --ui "$PWD/plugin/build/web" \
  --output "$PWD/plugin/build/worker-evidence"
```

Verify a ZIP without installing into your actual Library:

```bash
python3.14 plugin/tests/check-package.py plugin/dist/Track2stem-0.1.1-macos-arm64-BUILD.zip
```

Replace `BUILD` with the generated artifact's timestamp. The check extracts into a temporary directory, runs the actual installer twice with an isolated home, and cleans up its own installation afterward.

The supported-host check fetches the pinned Studio Duo source into the ignored build directory, builds its actual test engine, and runs without an audio device or visible window. Use a new evidence directory for each format:

```bash
python3.14 plugin/tests/check-worker.py --fixture-only "$PWD/plugin/build/native-fixture.wav"
python3.14 plugin/tests/check-studio-duo.py \
  --plugin "$PWD/plugin/build/out/Track2stem.vst3" \
  --worker "$PWD/plugin/build/runtime-dist/track2stem-worker/track2stem-worker" \
  --models "$HOME/Library/Caches/Track2stem/models" \
  --fixture "$PWD/plugin/build/native-fixture.wav" \
  --output "$PWD/plugin/build/studio-duo-vst3-evidence"
```

Repeat with `Track2stem.component` and a different `--output` to exercise AU. The helper uses a temporary HOME, a minimal environment, process-local AU registration and real `.studioduo` project packages. Only native file-dialog selection is replaced. Native CI runs both formats against the freshly frozen worker and reuses the host build; its timeout includes this independent host compilation.

Native debugging can override `TRACK2STEM_WORKER`, `TRACK2STEM_DATA_DIR` and `TRACK2STEM_MODELS_DIR` before starting an isolated host. Worker logs are written under the selected data root. Do not point qualification tools at a user's live project or alter their global plugin catalog.

## Release workflow

[Native release](../.github/workflows/release.yml) follows the separate build, verified-artifact upload/download and publication pattern used for VST releases. It currently has **no automatic tag/push trigger**. Only `workflow_dispatch` is active, and `publish` defaults to `false`; creating a tag alone does not run or publish a release.

Maintain the same numeric core version in `plugin/config.h` (`PLUG_VERSION_STR` and `PLUG_VERSION_HEX`) and `plugin/CMakeLists.txt`. Preview the contract without changing files, commits, tags or releases:

```bash
python3.14 plugin/release.py --validate-tag v0.1.1
```

For an explicitly prepared existing tag, manually dispatch the workflow with that tag. Leave `publish=false` for a verified Actions package only. Setting `publish=true` explicitly enables the publishing job. This documentation does not authorize creating a tag or publishing a release.

The workflow checks out the exact `refs/tags/vVERSION` commit, verifies source/version agreement, builds the full Apple Silicon VST3/AU/CPU package, exercises actual frozen inference, and tests installation in an isolated HOME. Publication rechecks downloaded SHA-256 sidecars, source revision, clean-source metadata, numeric bundle versions and Mach-O arm64 headers. It creates a draft GitHub Release, verifies the uploaded assets again, then publishes that draft. Existing releases are never updated or overwritten automatically; failures can leave a draft for explicit recovery.

Release assets are `Track2stem-VERSION-macos-arm64.zip` plus `.zip.sha256`, containing both plugin formats, the portable runtime, installer, notices and corresponding source/patches. No weights are bundled. SemVer prerelease/build suffixes remain in the tag, archive name and `BuildInfo.json`; host bundle/plugin version fields retain their required numeric core. Prerelease tags are marked as GitHub prereleases. Signing remains ad-hoc, not Developer ID/notarization.

To enable future automatic releases, a maintainer must explicitly uncomment the `push.tags: ['v*']` trigger in the workflow. The same validated build/publication pipeline then runs for new version tags. Repository visibility changes do not silently enable it.

## Runtime and dependency licenses

Track2stem's own code remains MIT. iPlug2 uses a zlib-like license; its WebView component and the VST3 SDK are MIT. Their original notices and the applied patch remain part of the build/package evidence.

Full-kit drum transcription calls the separately licensed ADT_STR CPU component through a subprocess/JSON boundary. That component and its downloaded weights retain CC-BY-SA-4.0. The native package includes the adapted component source, attribution and license; model weights remain first-use downloads. This is a separate licensing obligation, not a claim that Track2stem's MIT license relicenses the component.

The distribution includes separate notices for Python dependencies, Node.js, CPython, and the fonts. FFmpeg is built with GPL and nonfree components disabled, using LGPL LAME and a source-built PyAV. Corresponding FFmpeg/LAME/PyAV source archives, checksums and build instructions accompany the package. The LGPL libraries remain replaceable; rebuilding modified binaries may require local ad-hoc signing.

Neural vocal inference includes MIT Asteroid primitive source and the CC-BY-4.0 MedleyVox checkpoint attribution. The original unlicensed research implementation is not copied. Model weights remain first-use downloads, and the spatial vocal method requires none. Respect each model's upstream terms; this repository's MIT license does not grant blanket model rights. See [model downloads](configuration.md#model-downloads).
