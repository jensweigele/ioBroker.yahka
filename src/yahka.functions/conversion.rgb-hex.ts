import { IConversionFunction } from '../yahka.interfaces';
import { TIOBrokerConversionBase } from './conversion.base';

type THsvComponent = 'hue' | 'saturation' | 'brightness';

interface IHsvColor {
    hue: number;
    saturation: number;
    value: number;
}

interface IRgbWriteBatch {
    value: string;
    writer: (ioValue: any, callback: () => void) => void;
    callbacks: Array<() => void>;
    scheduled: boolean;
    writing: boolean;
}

function htmlHexToHsv(value: any): IHsvColor | undefined {
    if (typeof value !== 'string') {
        return undefined;
    }

    const match = value.trim().match(/^#?([\da-f]{3}|[\da-f]{6})$/i);
    if (!match) {
        return undefined;
    }

    let hex = match[1];
    if (hex.length === 3) {
        hex = [...hex].map(character => `${character}${character}`).join('');
    }
    const red = parseInt(hex.slice(0, 2), 16) / 255;
    const green = parseInt(hex.slice(2, 4), 16) / 255;
    const blue = parseInt(hex.slice(4, 6), 16) / 255;
    const maximum = Math.max(red, green, blue);
    const minimum = Math.min(red, green, blue);
    const difference = maximum - minimum;
    let hue = 0;

    if (difference !== 0) {
        if (maximum === red) {
            hue = 60 * (((green - blue) / difference) % 6);
        } else if (maximum === green) {
            hue = 60 * ((blue - red) / difference + 2);
        } else {
            hue = 60 * ((red - green) / difference + 4);
        }
    }

    return {
        hue: (hue + 360) % 360,
        saturation: maximum === 0 ? 0 : (difference / maximum) * 100,
        value: maximum * 100,
    };
}

function hsvToHtmlHex(color: IHsvColor): string {
    const hue = ((color.hue % 360) + 360) % 360;
    const saturation = Math.min(100, Math.max(0, color.saturation)) / 100;
    const value = Math.min(100, Math.max(0, color.value)) / 100;
    const chroma = value * saturation;
    const intermediate = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
    const offset = value - chroma;
    let red = 0;
    let green = 0;
    let blue = 0;

    if (hue < 60) {
        red = chroma;
        green = intermediate;
    } else if (hue < 120) {
        red = intermediate;
        green = chroma;
    } else if (hue < 180) {
        green = chroma;
        blue = intermediate;
    } else if (hue < 240) {
        green = intermediate;
        blue = chroma;
    } else if (hue < 300) {
        red = intermediate;
        blue = chroma;
    } else {
        red = chroma;
        blue = intermediate;
    }

    const toHex = (value: number): string => Math.round((value + offset) * 255).toString(16).padStart(2, '0');
    return `#${toHex(red)}${toHex(green)}${toHex(blue)}`;
}

export class TIoBrokerConversion_RGBHexToHomeKit extends TIOBrokerConversionBase implements IConversionFunction {
    private static colorCache = new Map<string, IHsvColor>();
    private static writeBatches = new Map<string, IRgbWriteBatch>();
    private localColor: IHsvColor | undefined;

    constructor(adapter: ioBroker.Adapter, private component: THsvComponent, private stateId?: string) {
        super(adapter, `rgbHexToHomeKit${component}`);
    }

    private getCurrentColor(): IHsvColor | undefined {
        return this.stateId ? TIoBrokerConversion_RGBHexToHomeKit.colorCache.get(this.stateId) : this.localColor;
    }

    private setCurrentColor(color: IHsvColor): void {
        if (this.stateId) {
            TIoBrokerConversion_RGBHexToHomeKit.colorCache.set(this.stateId, color);
        } else {
            this.localColor = color;
        }
    }

    public toHomeKit(value: any): number {
        const parsedColor = htmlHexToHsv(value);
        if (parsedColor) {
            const currentColor = this.getCurrentColor();
            if (currentColor && parsedColor.value === 0) {
                parsedColor.hue = currentColor.hue;
                parsedColor.saturation = currentColor.saturation;
            } else if (currentColor && parsedColor.saturation === 0) {
                parsedColor.hue = currentColor.hue;
            }
            if (!this.stateId || !TIoBrokerConversion_RGBHexToHomeKit.writeBatches.has(this.stateId)) {
                this.setCurrentColor(parsedColor);
            }
        }
        const color = this.getCurrentColor() ?? { hue: 0, saturation: 0, value: 100 };
        const component = this.component === 'brightness' ? 'value' : this.component;
        return Math.round(color[component]);
    }

    public toIOBroker(value: any): string {
        const color = this.getCurrentColor() ?? { hue: 0, saturation: 0, value: 100 };
        const numericValue = Number(value);
        if (!Number.isFinite(numericValue)) {
            return hsvToHtmlHex(color);
        }

        const nextColor = { ...color };
        if (this.component === 'hue') {
            nextColor.hue = ((numericValue % 360) + 360) % 360;
        } else if (this.component === 'brightness') {
            nextColor.value = Math.min(100, Math.max(0, numericValue));
        } else {
            nextColor.saturation = Math.min(100, Math.max(0, numericValue));
        }

        const hexColor = hsvToHtmlHex(nextColor);
        const parsedColor = htmlHexToHsv(hexColor) ?? nextColor;
        if (parsedColor.value === 0) {
            parsedColor.hue = nextColor.hue;
            parsedColor.saturation = nextColor.saturation;
        } else if (parsedColor.saturation === 0) {
            parsedColor.hue = nextColor.hue;
        }
        this.setCurrentColor(parsedColor);
        return hexColor;
    }

    public toIOBrokerBatched(
        value: any,
        writer: (ioValue: any, callback: () => void) => void,
        callback: () => void,
    ): void {
        const ioValue = this.toIOBroker(value);
        if (!this.stateId) {
            writer(ioValue, callback);
            return;
        }

        let batch = TIoBrokerConversion_RGBHexToHomeKit.writeBatches.get(this.stateId);
        if (!batch) {
            batch = { value: ioValue, writer, callbacks: [], scheduled: false, writing: false };
            TIoBrokerConversion_RGBHexToHomeKit.writeBatches.set(this.stateId, batch);
        }
        batch.value = ioValue;
        batch.writer = writer;
        batch.callbacks.push(callback);

        if (!batch.scheduled && !batch.writing) {
            batch.scheduled = true;
            setImmediate(() => {
                batch.scheduled = false;
                this.writeLatestValue(batch);
            });
        }
    }

    private writeLatestValue(batch: IRgbWriteBatch): void {
        const value = batch.value;
        batch.writing = true;
        batch.writer(value, () => {
            batch.writing = false;
            if (batch.value !== value) {
                this.writeLatestValue(batch);
                return;
            }

            if (this.stateId) {
                TIoBrokerConversion_RGBHexToHomeKit.writeBatches.delete(this.stateId);
            }
            const callbacks = batch.callbacks.splice(0);
            for (const queuedCallback of callbacks) {
                queuedCallback();
            }
        });
    }
}