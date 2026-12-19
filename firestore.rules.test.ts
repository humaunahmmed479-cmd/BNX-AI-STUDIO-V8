// Reference test specification for the 12 Dirty Dozen payloads against firestore.rules.
// Intended for @firebase/rules-unit-testing when running the Firebase Local Emulator Suite.
export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Regular user cannot write /appConfig/global', path: 'appConfig/global', op: 'write', expectDenied: true },
  { id: 2, name: 'Unauthenticated user cannot read /users/u1', path: 'users/u1', op: 'get', expectDenied: true },
  { id: 3, name: 'Unverified admin email spoof rejected on /appConfig/global', path: 'appConfig/global', op: 'write', expectDenied: true },
  { id: 4, name: 'User cannot self-assign ADMIN role on create', path: 'users/u1', op: 'create', expectDenied: true },
  { id: 5, name: 'User cannot elevate dailyLimit on update', path: 'users/u1', op: 'update', expectDenied: true },
  { id: 6, name: 'Shadow ghost field rejected on update', path: 'users/u1', op: 'update', expectDenied: true },
  { id: 7, name: 'Cross-user PII read rejected', path: 'users/u2', op: 'get', expectDenied: true },
  { id: 8, name: 'Unfiltered /users list query rejected for non-admin', path: 'users', op: 'list', expectDenied: true },
  { id: 9, name: 'Project create with mismatched ownerId rejected', path: 'users/u1/projects/p1', op: 'create', expectDenied: true },
  { id: 10, name: 'Banned user blocked by Master Gate on project create', path: 'users/u1/projects/p2', op: 'create', expectDenied: true },
  { id: 11, name: 'Client-forged timestamp rejected', path: 'users/u1/projects/p3', op: 'create', expectDenied: true },
  { id: 12, name: 'Oversized ID / payload rejected', path: 'users/u1/projects/bad_id', op: 'create', expectDenied: true },
  { id: 13, name: 'Mismatched BDT amount or >24h expired SMS claim rejected', path: 'sms_transactions/sms_1', op: 'update', expectDenied: true },
  { id: 14, name: 'Deleting verified or unexpired SMS transaction rejected for non-admin', path: 'sms_transactions/sms_1', op: 'delete', expectDenied: true },
];

