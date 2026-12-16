/**
 * TRON HD Wallet Derivation
 * Derives per-user TRON addresses from HD mnemonic seed
 * Path: m/44'/195'/0'/0/{index}
 */

import * as functions from 'firebase-functions'
import * as admin from 'firebase-admin'
import * as bip39 from 'bip39'
import { BIP32Factory } from 'bip32'
import * as ecc from 'tiny-secp256k1'
import TronWeb from 'tronweb'

const db = admin.firestore()

/**
 * TRON coin type (BIP44)
 */
const TRON_COIN_TYPE = 195

/**
 * Derivation path template: m/44'/195'/0'/0/{index}
 */
function getDerivationPath(index: number): string {
  return `m/44'/${TRON_COIN_TYPE}'/0'/0/${index}`
}

/**
 * Derive TRON address from mnemonic and index
 */
export async function deriveTronAddress(mnemonic: string, index: number): Promise<{ address: string; path: string }> {
  // Validate mnemonic
  if (!mnemonic || typeof mnemonic !== 'string') {
    throw new Error('Invalid mnemonic')
  }

  // Convert mnemonic to seed using bip39
  const seed = await bip39.mnemonicToSeed(mnemonic)
  
  // Create HD key from seed using bip32
  const bip32Factory = BIP32Factory(ecc)
  const hdKey = bip32Factory.fromSeed(Buffer.from(seed))
  
  // Derive key at path
  const path = getDerivationPath(index)
  const derivedKey = hdKey.derivePath(path)
  
  if (!derivedKey.privateKey) {
    throw new Error('Failed to derive private key')
  }
  
  // Convert private key to TRON address
  // TRON uses secp256k1, same as Bitcoin
  // bip32 privateKey is a Buffer
  const privateKeyBuffer = derivedKey.privateKey
  if (!privateKeyBuffer) {
    throw new Error('Failed to get private key')
  }
  const privateKeyHex = Buffer.isBuffer(privateKeyBuffer) 
    ? privateKeyBuffer.toString('hex')
    : Buffer.from(privateKeyBuffer).toString('hex')
  
  // Use TronWeb static utility to get address from private key
  // TronWeb.address is a static utility, not an instance method
  const address = (TronWeb as any).address.fromPrivateKey(privateKeyHex)
  
  return {
    address,
    path,
  }
}

/**
 * Which master seed the configured `tron.master_seed` is. Bump `tron.seed_version`
 * in the functions config whenever the seed is rotated: every user's address that was
 * derived from an older seed is retired (kept in `chain_addresses.tron_retired`) and
 * replaced with one derived from the new seed the next time it is requested.
 * Addresses from a rotated-out seed must never be shown or used again.
 */
export function currentTronSeedVersion(): string {
  return String(functions.config().tron?.seed_version || '1')
}

/**
 * Get or create TRON address for user
 * Uses system/counters doc to track tronIndex
 */
export async function ensureTronAddress(userId: string): Promise<{ address: string; index: number; path: string }> {
  // Check if user already has TRON address
  const userRef = db.collection('users').doc(userId)
  const userSnap = await userRef.get()
  
  if (userSnap.exists) {
    const userData = userSnap.data()
    const chainAddresses = userData?.chain_addresses as any
    
    const storedVersion = String(chainAddresses?.tron?.seedVersion || '1')
    if (chainAddresses?.tron?.address && storedVersion !== currentTronSeedVersion()) {
      // Derived from a rotated-out seed: retire it, then fall through to a fresh one.
      await userRef.set(
        {
          chain_addresses: {
            tron_retired: admin.firestore.FieldValue.arrayUnion({
              address: chainAddresses.tron.address,
              index: chainAddresses.tron.index ?? null,
              path: chainAddresses.tron.path ?? null,
              seedVersion: storedVersion,
              retiredAtMs: Date.now(),
            }),
            tron: admin.firestore.FieldValue.delete(),
          },
        },
        { merge: true }
      )
    } else if (chainAddresses?.tron?.address) {
      // User already has address, return it
      return {
        address: chainAddresses.tron.address,
        index: chainAddresses.tron.index,
        path: chainAddresses.tron.path,
      }
    }
  }
  
  // Get mnemonic from env
  const mnemonic = functions.config().tron?.master_seed
  if (!mnemonic) {
    throw new Error('TRON_MASTER_SEED not configured')
  }
  
  // Get next index from system/counters
  const countersRef = db.collection('system').doc('counters')
  
  let tronIndex: number = 0
  await db.runTransaction(async (t) => {
    const countersSnap = await t.get(countersRef)
    const countersData = countersSnap.data() || {}
    
    // Get current index or start at 0
    tronIndex = countersData.tronIndex || 0
    
    // Increment for next user
    t.set(countersRef, {
      ...countersData,
      tronIndex: tronIndex + 1,
    }, { merge: true })
  })
  
  // Derive address
  const { address, path } = await deriveTronAddress(mnemonic, tronIndex)
  
  // Store on user doc
  const now = admin.firestore.Timestamp.now()
  await userRef.set({
    chain_addresses: {
      tron: {
        address,
        index: tronIndex,
        path,
        seedVersion: currentTronSeedVersion(),
        createdAt: now,
      },
    },
  }, { merge: true })
  
  console.log('[TronHdWallet] Assigned TRON address to user', {
    userId,
    address,
    index: tronIndex,
    path,
  })
  
  return {
    address,
    index: tronIndex,
    path,
  }
}

