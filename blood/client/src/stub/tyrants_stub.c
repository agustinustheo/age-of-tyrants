// Portable no-op stubs for Linux and Windows matching the tyrants_host_* C ABI.
// Compiled with: -std=c23 -Wall -Wextra -Werror

#include <stdint.h>

int32_t tyrants_host_play_audio(const uint8_t *path_ptr, uint64_t path_len, float volume, int32_t loop_flag) {
    (void)path_ptr;
    (void)path_len;
    (void)volume;
    (void)loop_flag;
    return 0;
}

void tyrants_host_stop_music(void) {}

void tyrants_host_set_muted(int32_t muted) {
    (void)muted;
}

int32_t tyrants_host_poll_mouse(double *out_xyw, uint64_t xyw_len, int32_t *out_buttons, uint64_t btn_len) {
    if (out_xyw && xyw_len >= 3uLL) {
        out_xyw[0] = 0.0;
        out_xyw[1] = 0.0;
        out_xyw[2] = 0.0;
    }
    if (out_buttons && btn_len >= 1uLL) {
        out_buttons[0] = 0;
    }
    return 0;
}
