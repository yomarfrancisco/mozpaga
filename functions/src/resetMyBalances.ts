/**
 * Cloud Function: resetMyBalances
 *
 * Disabled. Nothing live needs this. Wallet resets must not be callable.
 */

import * as functions from 'firebase-functions'
import { refuseDisabledCallable } from './admin/adminAccess'

export const resetMyBalances = functions
  .region('us-central1')
  .https.onCall(async (_data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Login required')
    }
    refuseDisabledCallable()
  })
