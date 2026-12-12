import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isUniqueError } from '../storage.mjs';

test('recognizes a duplicate registration from local and remote SQLite', () => {
  assert.equal(isUniqueError({ errcode:2067 }),true);
  assert.equal(isUniqueError({ code:'SQLITE_CONSTRAINT_UNIQUE' }),true);
  assert.equal(isUniqueError({ code:'SQLITE_CONSTRAINT', message:'SQLite error: UNIQUE constraint failed: users.email' }),true);
  assert.equal(isUniqueError({ code:'SQLITE_CONSTRAINT', message:'SQLite error: FOREIGN KEY constraint failed' }),false);
});
