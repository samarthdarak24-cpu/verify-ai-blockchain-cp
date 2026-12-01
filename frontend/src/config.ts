/**
 * Build-time configuration.
 *
 * PUBLIC_MODE is set for the static public deployment: there is no Express API
 * there, so every read goes straight to the Sepolia RPC from the browser and the
 * demo workspace is replaced by the on-chain verifier.
 */
export const PUBLIC_MODE = import.meta.env.VITE_PUBLIC_MODE === '1'

export const CONTRACT_ADDRESS = (import.meta.env.VITE_CONTRACT_ADDRESS as string | undefined) ?? ''

export const SEPOLIA_CHAIN = 11155111

export function shortAddress(address: string): string {
  return address ? `${address.slice(0, 6)}…${address.slice(-4)}` : 'not configured'
}
