import { readFileSync, statSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import deck from '../content/animals.json'
assert.equal(deck.id, 'animals')
assert.equal(deck.cards.length, 48)
assert.equal(new Set(deck.cards.map((c) => c.id)).size, 48)
for (const { id, name, theme, image } of deck.cards) {
  assert(/^[a-z]+(-[a-z]+)*$/.test(id) && name.trim() && theme === 'animals')
  assert.equal(image, '/assets/cards/animals/' + id + '.webp')
  assert(statSync('client/public' + image).size > 0)
}
assert.deepEqual(deck, JSON.parse(readFileSync('data/animals.json', 'utf8')))
assert.equal(new Set(deck.cards.map((c) => c.name.trim())).size, 48)
const expected = [
  ...deck.cards.map((c) => c.image.slice(1)),
  ...Array.from({ length: 8 }, (_, i) => 'assets/avatars/avatar-0' + (i + 1) + '.webp'),
  ...['click', 'flip', 'turn', 'correct', 'wrong', 'round-end'].map((id) => 'assets/audio/' + id + '.mp3'),
  ...['app-icon', 'burst', 'card-back', 'check', 'cross', 'crown', 'identity-unknown', 'uncertain'].map(
    (id) => 'assets/ui/' + id + '.svg',
  ),
  ...['favicon.ico', 'icon.png', 'logo.png', 'logo.webp'].map((file) => 'assets/logo/' + file),
]
const actual = readdirSync('client/public', { recursive: true, encoding: 'utf8' })
  .map((f) => f.replaceAll('\\', '/'))
  .filter((f) => statSync('client/public/' + f).isFile())
assert.deepEqual(actual.sort(), expected.sort(), 'Unexpected or missing public files')
for (const file of expected) {
  const source = readFileSync(file)
  assert(
    source.length > 0 && source.equals(readFileSync('client/public/' + file)),
    file + ' differs from original',
  )
}
console.log('48 cards and 74 runtime files verified')
