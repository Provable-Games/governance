import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";
import { shortString, type BigNumberish } from "starknet";

// The type scale uses custom names (text-body-sm, text-h2, ...). Without
// this, tailwind-merge reads them as text colours and drops the real colour
// class (e.g. text-on-accent on gold buttons).
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        {
          text: [
            "caption",
            "label",
            "body-sm",
            "body",
            "h3",
            "h2",
            "num-lg",
            "num-xl",
            "title",
            "title-lg",
            "display",
            "display-lg",
          ],
        },
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const stringToFelt = (v: string): BigNumberish =>
  v ? shortString.encodeShortString(v) : "0x0";

export const feltToString = (v: BigNumberish): string => {
  return BigInt(v) > 0n ? shortString.decodeShortString(bigintToHex(v)) : "";
};

export const bigintToHex = (v: BigNumberish): `0x${string}` =>
  !v ? "0x0" : `0x${BigInt(v).toString(16)}`;

export function indexAddress(address: string) {
  return address.replace(/^0x0+/, "0x");
}
