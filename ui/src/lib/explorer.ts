/** Block explorer links (Voyager). Change the base here to switch explorer. */
const EXPLORER = "https://voyager.online";

export const explorerContract = (address: string) => `${EXPLORER}/contract/${address}`;
export const explorerTx = (hash: string) => `${EXPLORER}/tx/${hash}`;
export const EXPLORER_NAME = "Voyager";
