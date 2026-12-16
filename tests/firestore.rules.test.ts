import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const rulesText = fs.readFileSync(rulesPath, 'utf8');

describe('Firestore security rules Dirty Dozen structural verification', () => {
  it('contains default-deny catch-all safety net', () => {
    assert.match(rulesText, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  });

  it('enforces verified email on signed-in writes', () => {
    assert.match(rulesText, /request\.auth != null && request\.auth\.token\.email_verified == true/);
  });

  it('prevents closed periods from being updated or reopened', () => {
    assert.match(rulesText, /existing\(\)\.status != 'Closed'/);
    assert.match(rulesText, /get\(\/databases\/\$\(database\)\/documents\/allowancePeriods\/\$\(existing\(\)\.periodId\)\)\.data\.status != 'Closed'/);
  });

  it('forbids blanket list queries on parentInvites and enforces studentId on student lists', () => {
    assert.match(rulesText, /match \/parentInvites\/\{tokenHash\}[\s\S]*allow list: if false;/);
    assert.match(rulesText, /allow list: if isSignedIn\(\) && existing\(\)\.studentId == request\.auth\.uid;/);
  });

  it('gates pilotMetrics reads strictly behind isAdmin() and validates request.time timestamps', () => {
    assert.match(rulesText, /match \/pilotMetrics\/\{uid\}[\s\S]*allow list: if isAdmin\(\);/);
    assert.match(rulesText, /incoming\(\)\.createdAt == request\.time/);
    assert.match(rulesText, /incoming\(\)\.updatedAt == request\.time/);
  });
});
