#include "libatari800/libatari800.h"
#include "colours.h"

static input_template_t input;

int boot(int xe, int pal, int disk) {
    char *args[] = {"atari800", xe ? "-xe" : "-xl", pal ? "-pal" : "-ntsc",
                    "-xl-rev", "altirra", "-nobasic", disk ? "boot.atr" : NULL, NULL};
    libatari800_clear_input_array(&input);
    return libatari800_init(-1, args);
}

void step(int joystick, int fire) {
    input.joy0 = joystick;
    input.trig0 = fire;
    libatari800_next_frame(&input);
}

const int *palette(void) {
    return Colours_table;
}
