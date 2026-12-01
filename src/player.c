#include "libatari800/libatari800.h"
#include "colours.h"

static input_template_t input;

int boot(int machine, int pal, int media, int basic) {
    static char *models[] = {"-xl","-xe","-atari","-320xe","-576xe","-1088xe"};
    if (machine < 0 || machine >= 6) return 0;
    char *args[] = {"atari800", models[machine], pal ? "-pal" : "-ntsc",
                    basic ? "-basic" : "-nobasic", media == 2 ? "boot.xex" : media == 1 ? "boot.atr" : NULL, NULL};
    libatari800_clear_input_array(&input);
    return libatari800_init(-1, args);
}

void step(int joystick, int fire, int character, int code, int control, int panel) {
    input.joy0 = joystick;
    input.trig0 = fire;
    input.start = !!(panel & 1);
    input.select = !!(panel & 2);
    input.option = !!(panel & 4);
    input.special = (panel & 8) ? 2 : (panel & 32) ? 5 : 0; /* libatari800 warm start */
    input.keychar = (panel & 56) ? 0 : character;
    input.keycode = (panel & 40) ? 0 : (panel & 16) ? AKEY_HELP : code;
    input.control = control;
    libatari800_next_frame(&input);
}

const int *palette(void) { return Colours_table; }
