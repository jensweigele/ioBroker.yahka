/** Random source returning a float in [0, 1), like Math.random. */
export type Rng = () => number;

/** What HomeKit takes as a username: a MAC address. */
export const USERNAME_PATTERN = /^([0-9a-fA-F]{2}:){5}[0-9a-fA-F]{2}$/;

/** Creates the address (like a MAC address) under which HomeKit knows a bridge, own device or camera. */
export function generateUsername(rng: Rng): string {
    const octets: string[] = [];
    for (let i = 0; i < 6; i++) {
        octets[i] = `00${Math.floor(rng() * 256).toString(16)}`.slice(-2);
    }
    return octets.join(":");
}
