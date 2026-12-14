// Included at the end of the pinned AltirraSDL Libretro adapter so we can
// forward native Atari scan codes without a round trip through PC key IDs.
#include <emscripten/emscripten.h>

namespace web {
constexpr unsigned width = 336, height = 240;
uint32_t pixels[width * height];
int16_t pcm[4096 * 2];
size_t frames;
unsigned buttons[2];
retro_system_av_info av;
const char *systemName, *ram, *standard, *basicMode;

// Each WebAssembly instance owns one cold boot. Keep legacy defaults for
// callers that start the core without supplying browser preferences.
const char *sio = "disk", *stereo = "disabled", *drive = "disabled";
const char *tier = "performance", *artifact = "none", *filters = "auto", *crop = "normal";

bool environment(unsigned command, void *data) {
    switch (command) {
    case RETRO_ENVIRONMENT_SET_PIXEL_FORMAT:
        return *static_cast<retro_pixel_format *>(data) == RETRO_PIXEL_FORMAT_XRGB8888;
    case RETRO_ENVIRONMENT_GET_CAN_DUPE:
        *static_cast<bool *>(data) = true;
        return true;
    case RETRO_ENVIRONMENT_GET_VARIABLE: {
        auto &option = *static_cast<retro_variable *>(data);
        const retro_variable settings[] = {
            {"altirra_system", systemName}, {"altirra_memory", ram},
            {"altirra_video_standard", standard}, {"altirra_basic", basicMode},
            {"altirra_os_firmware", "internal"}, {"altirra_basic_firmware", "internal"},
            {"altirra_vkbd_toggle", "none"}, {"altirra_input_port1", "joystick"},
            {"altirra_input_port2", "joystick"},
            {"altirra_performance_tier", tier}, {"altirra_artifacting", artifact},
            {"altirra_sio_patch", sio}, {"altirra_stereo_pokey", stereo},
            {"altirra_drive_sounds", drive}, {"altirra_audio_filters", filters},
            {"altirra_crop_overscan", crop},
        };
        for (const auto &value : settings) {
            if (!std::strcmp(value.key, option.key)) {
                option.value = value.value;
                return true;
            }
        }
        option.value = nullptr;
    }
    }
    return false;
}

void video(const void *data, unsigned w, unsigned h, size_t pitch) {
    if (!data || !w || !h) return;
    for (unsigned y = 0; y < height; ++y) {
        const auto *row = static_cast<const uint32_t *>(data) + y * h / height * (pitch / 4);
        for (unsigned x = 0; x < width; ++x) {
            const uint32_t rgb = row[x * w / width];
            pixels[y * width + x] = 0xff000000 | ((rgb & 255) << 16)
                | (rgb & 0xff00) | ((rgb >> 16) & 255);
        }
    }
}

size_t audio(const int16_t *samples, size_t count) {
    const size_t n = std::min(count, 4096 - frames);
    if (n) std::memcpy(pcm + frames * 2, samples, n * 4);
    frames += n;
    return count;
}

int16_t input(unsigned port, unsigned device, unsigned, unsigned id) {
    return port < 2 && device == RETRO_DEVICE_JOYPAD && id < 16 && (buttons[port] & (1u << id));
}
}

extern "C" {
// Ordinals match the explicit option values in the Altirra settings panel.
EMSCRIPTEN_KEEPALIVE int configure(int fast, int dual, int sounds, int quality,
                                   unsigned artifact, unsigned filters, unsigned crop) {
    static const char *artifacts[] = {"auto", "none", "ntsc", "ntschi", "pal", "palhi"};
    static const char *filterModes[] = {"auto", "disabled", "enabled"};
    static const char *borders[] = {"normal", "extended", "full"};
    if (artifact >= 6 || filters >= 3 || crop >= 3) return 0;
    web::sio = fast ? "disk" : "off";
    web::stereo = dual ? "enabled" : "disabled";
    web::drive = sounds ? "enabled" : "disabled";
    web::tier = quality ? "quality" : "performance";
    web::artifact = artifacts[artifact];
    web::filters = filterModes[filters];
    web::crop = borders[crop];
    return 1;
}

EMSCRIPTEN_KEEPALIVE int boot(int model, int pal, int media, int basic) {
    static const char *systems[] = {"800xl", "130xe", "800", "130xe", "130xe", "130xe"};
    static const char *memory[] = {"64K", "128K", "48K", "320K_Compy", "576K", "1088K"};
    if (model < 0 || model >= 6) return 0;
    web::systemName = systems[model];
    web::ram = memory[model];
    web::standard = pal ? "pal" : "ntsc";
    web::basicMode = basic ? "enabled" : "disabled";
    retro_set_environment(web::environment);
    retro_set_video_refresh(web::video);
    retro_set_audio_sample_batch(web::audio);
    retro_set_input_poll([] {});
    retro_set_input_state(web::input);
    retro_init();
    retro_game_info game{};
    game.path = media == 2 ? "/boot.xex" : "/boot.atr";
    if (!retro_load_game(media ? &game : nullptr)) return 0;
    // The original 800 uses a BASIC cartridge instead of an internal ROM.
    if (model == 2 && basic) {
        g_sim.LoadCartridgeBASIC();
        g_sim.ColdReset();
        g_sim.Resume();
    }
    retro_get_system_av_info(&web::av);
    return 1;
}

EMSCRIPTEN_KEEPALIVE void step(int stick, int fire, int ch, int code, int ctrl, int panel) {
    for (unsigned port = 0; port < 2; ++port) {
        const unsigned directions = (stick >> (4 * port)) & 15;
        web::buttons[port] = (directions << RETRO_DEVICE_ID_JOYPAD_UP) | ((fire >> port) & 1);
    }
    SetKeyboardConsoleSwitch(kATUIKeyScanCode_Start, panel & 1);
    SetKeyboardConsoleSwitch(kATUIKeyScanCode_Select, panel & 2);
    SetKeyboardConsoleSwitch(kATUIKeyScanCode_Option, panel & 4);
    HandleKeyboardSpecialScanCode(kATUIKeyScanCode_Break, panel & 32);
    // Non-printable characters bypass the cooked Unicode table.
    switch (ch) {
    case 8:  code = 0x34; break; // Backspace
    case 9:  code = 0x2c; break; // Tab
    case 10: code = 0x0c; break; // Return
    case 27: code = 0x1c; break; // Escape
    }
    uint8 key = code;
    if (panel & 8) g_sim.WarmReset();
    else if (panel & 16) g_sim.GetPokey().PushKey(0x11, false);
    else if (code || (ch && ATUIGetDefaultScanCodeForCharacter(ch, key)))
        g_sim.GetPokey().PushKey(key | (ctrl ? 0x80 : 0), false);
    web::frames = 0;
    retro_run();
}

EMSCRIPTEN_KEEPALIVE double fps() { return web::av.timing.fps; }
EMSCRIPTEN_KEEPALIVE double rate() { return web::av.timing.sample_rate; }
EMSCRIPTEN_KEEPALIVE uint32_t *screen() { return web::pixels; }
EMSCRIPTEN_KEEPALIVE int16_t *sound() { return web::pcm; }
EMSCRIPTEN_KEEPALIVE unsigned sound_bytes() { return web::frames * 4; }
}
