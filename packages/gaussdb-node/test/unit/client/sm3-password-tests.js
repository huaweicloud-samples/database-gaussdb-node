'use strict'
const assert = require('assert')
const crypto = require('crypto')
const helper = require('./test-helper')
const BufferList = require('../../buffer-list')
const { gaussdbSm3PasswordHash } = require('../../../lib/crypto/rfc5802')

const suite = new helper.Suite()
const password = '测试-Password1!'
const proof = '0f7e51a908e720eb805e1b1387d364417409bf3edb4791d867c6aa86577ed901'

function challenge(method = 3, salt = '01ab'.repeat(16), iterations = 10000) {
  return new BufferList()
    .addInt32(method)
    .add(Buffer.from(salt + '09ef3412'))
    .addInt32(iterations)
    .join()
}

suite.testAsync('sends an SM3 password proof using the server iteration count', async () => {
  const client = helper.createClient()
  client.password = () => password
  const stream = client.connection.stream
  const request = new BufferList().addInt32(13).add(challenge()).join(true, 'R')
  if (!crypto.getHashes().includes('sm3')) {
    await assert.rejects(gaussdbSm3PasswordHash(password, challenge()), /requires SM3 support/)
    return
  }

  const response = await new Promise((resolve) => {
    stream.write = resolve
    stream.emit('data', request)
  })
  assert.deepStrictEqual(response, new BufferList().addCString(proof).join(true, 'p'))
})

suite.testAsync('rejects invalid SM3 challenges and a missing password', async () => {
  await assert.rejects(gaussdbSm3PasswordHash(password, challenge(2)), /invalid.*challenge/i)
  await assert.rejects(gaussdbSm3PasswordHash(password, challenge().slice(0, -1)), /invalid.*challenge/i)
  await assert.rejects(gaussdbSm3PasswordHash(password, challenge(3, 'xx'.repeat(32))), /invalid.*salt or token/i)
  await assert.rejects(gaussdbSm3PasswordHash(password, challenge(3, '01ab'.repeat(16), 0)), /iteration count/)
  await assert.rejects(gaussdbSm3PasswordHash(password, challenge(3, '01ab'.repeat(16), 10000001)), /iteration count/)
  await assert.rejects(gaussdbSm3PasswordHash(null, challenge()), /requires a non-empty password/)
})
