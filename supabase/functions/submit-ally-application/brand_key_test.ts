import { assertEquals } from 'jsr:@std/assert@1';
import { brandKeyFrom } from './brandKey.ts';
Deno.test('www and path stripped', () => assertEquals(brandKeyFrom('https://www.Example.com/shop'), 'example.com'));
Deno.test('two-part suffix keeps three labels', () => assertEquals(brandKeyFrom('https://shop.example.co.uk'), 'example.co.uk'));
Deno.test('subdomain reduced', () => assertEquals(brandKeyFrom('http://a.b.example.com'), 'example.com'));
Deno.test('unparseable is null', () => assertEquals(brandKeyFrom('not a url'), null));
Deno.test('non-http is null', () => assertEquals(brandKeyFrom('ftp://example.com'), null));
