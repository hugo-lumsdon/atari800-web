#include "libatari800/libatari800.h"
#include "colours.h"

static input_template_t input;

int boot(int machine, int pal, int disk, int basic) {
    static char *models[] = {"-xl","-xe","-atari","-320xe","-576xe","-1088xe"};
    if (machine < 0 || machine >= 6) return 0;
    char *args[] = {"atari800", models[machine], pal ? "-pal" : "-ntsc",
                    basic ? "-basic" : "-nobasic", disk ? "boot.atr" : NULL, NULL};
    libatari800_clear_input_array(&input);
    return libatari800_init(-1, args);
}

void step(int joystick, int fire, int character, int code, int control) {
    input.joy0 = joystick;
    input.trig0 = fire;
    input.keychar = character;
    input.keycode = code;
    input.control = control;
    libatari800_next_frame(&input);
}

const int *palette(void) { return Colours_table; }
