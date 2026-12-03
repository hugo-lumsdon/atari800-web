#include "sio.h"
#include "libatari800/libatari800.h"
#include "colours.h"

static input_template_t input;
static int current_media;

/* The photographed drive switch controls D1 without resetting the computer.
 * Switching off closes the disk image; switching on reinserts the same ATR.
 * An XEX runs in RAM, so it continues when the drive is switched off. */
int drive_power(int enabled) {
    if (!enabled) {
        SIO_DisableDrive(1);
        return 1;
    }
    if (current_media == 1) {
        return SIO_Mount(1, "boot.atr", 0);
    }
    SIO_Dismount(1);
    return 1;
}

enum console_button {
    PANEL_START = 1, PANEL_SELECT = 2, PANEL_OPTION = 4, PANEL_RESET = 8, PANEL_HELP = 16, PANEL_BREAK_KEY = 32
};

/* JavaScript writes the selected file into Emscripten's filesystem before boot. */
int boot(int machine, int pal, int media, int basic) {
    static char *models[] = {"-xl", "-xe", "-atari", "-320xe", "-576xe", "-1088xe", "-5200"};

    if (machine < 0 || (unsigned)machine >= sizeof(models) / sizeof(models[0])) {
        return 0;
    }
    current_media = media;

    char *filename = NULL;
    if (media == 1) {
        filename = "boot.atr";
    } else if (media == 2) {
        filename = "boot.xex";
    } else if (media == 3) {
        filename = "boot.car";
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
    input.trig0 = fire & 1;
    /* Raw matrix codes already include Shift. Reflect it in SKSTAT as well;
     * character input retains libatari800's existing ASCII translation. */
    input.shift = !!((fire & 2) || (control & 2) || (!character && (code & 0x40)));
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
    input.control = control & 1;

    libatari800_next_frame(&input);
}

const int *palette(void) {
    return Colours_table;
}
