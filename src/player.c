#include "libatari800/libatari800.h"
#include "colours.h"
/* libatari800 and the core use equivalent, separately defined ULONG aliases. */
#undef ULONG
#include "sio.h"

static input_template_t input;
static SIO_UnitStatus powered_drive_status = SIO_NO_DISK;

/* A front-panel power switch disconnects D1 without losing the mounted disk. */
void drive_power(int enabled) {
    if (!enabled && SIO_drive_status[0] != SIO_OFF) {
        powered_drive_status = SIO_drive_status[0];
        SIO_drive_status[0] = SIO_OFF;
    } else if (enabled && SIO_drive_status[0] == SIO_OFF) {
        SIO_drive_status[0] = powered_drive_status;
    }
}

enum console_button {
    PANEL_START = 1, PANEL_SELECT = 2, PANEL_OPTION = 4, PANEL_RESET = 8, PANEL_HELP = 16, PANEL_BREAK_KEY = 32
};

/* JavaScript writes the selected file into Emscripten's filesystem before boot. */
int boot(int machine, int pal, int media, int basic) {
    static char *models[] = {"-xl", "-xe", "-atari", "-320xe", "-576xe", "-1088xe"};

    if (machine < 0 || (unsigned)machine >= sizeof(models) / sizeof(models[0])) {
        return 0;
    }

    char *filename = NULL;
    if (media == 1) {
        filename = "boot.atr";
    } else if (media == 2) {
        filename = "boot.xex";
    }

    char *args[] = {
        "atari800", models[machine], pal ? "-pal" : "-ntsc",
        basic ? "-basic" : "-nobasic", filename, NULL
    };

    libatari800_clear_input_array(&input);
    return libatari800_init(-1, args);
}

/* Apply one frame of host input. Reset and Break take priority over typed keys. */
void step(int joystick, int fire, int character, int code, int control, int panel) {
    input.joy0 = joystick;
    input.trig0 = fire;
    input.start = !!(panel & PANEL_START);
    input.select = !!(panel & PANEL_SELECT);
    input.option = !!(panel & PANEL_OPTION);
    input.special = 0;

    if (panel & PANEL_RESET) {
        input.special = 2;
    } else if (panel & PANEL_BREAK_KEY) {
        input.special = 5;
    }

    input.keychar = (panel & (PANEL_RESET | PANEL_HELP | PANEL_BREAK_KEY)) ? 0 : character;
    input.keycode = (panel & PANEL_HELP) ? AKEY_HELP : code;
    if (panel & (PANEL_RESET | PANEL_BREAK_KEY)) {
        input.keycode = 0;
    }
    input.control = control;

    libatari800_next_frame(&input);
}

const int *palette(void) {
    return Colours_table;
}
