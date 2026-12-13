import { readFileSync, statSync } from 'node:fs'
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
console.log('48 cards verified')
