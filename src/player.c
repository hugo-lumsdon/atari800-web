#include "libatari800/libatari800.h"
#include "colours.h"

static input_template_t input;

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
    if (!libatari800_init(-1, args)) return 0;

    /* Let the guest OS handle 6502 BRK interrupts. Initialisation resets this flag. */
    libatari800_continue_emulation_on_brk(1);
    return 1;
}

/* Apply one frame of host input. Reset and Break take priority over typed keys. */
void step(int joystick, int fire, int character, int code, int control, int panel) {
    input.joy0 = joystick & 15;
    input.joy1 = (joystick >> 4) & 15;
    input.trig0 = fire & 1;
    input.trig1 = (fire >> 1) & 1;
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
