## data model

### 001 mixed content loses the position of the text

Mixed content (`mixed="true"`) is represented as one text property next to the
child elements, so where the text sat between the children is not preserved:
`And <b>x</b> foo` is parsed to `{ b: ['x'], p: 'And  foo' }` and built back as
`And  foo<b>x</b>`.

### 002 the order of elements in repeating choices

A repeating `choice` becomes one optional array per element, so the relative
order of different elements (`<a/><b/><a/>`) is not preserved. The builder
writes them in schema order.

### 003 content matched by xs:any / anyType does not round-trip

Attributes, child elements and text of such content are siblings in the same
object, so the builder cannot tell them apart. It writes every property as a
child element unless it is marked: `'@name'` for an attribute, `'#text'` for
text. The parser does not produce those marks, so a parsed document builds back
differently: `<w attr="1"><x k="v">hi</x></w>` becomes
`<w><attr>1</attr><x><k>v</k><x>hi</x></x></w>`.

### 004 text key collisions are not reported

When an attribute or child element already uses the element's name, the text
property becomes `<name>_text`. Unlike attribute and element collisions, this
renaming is not listed in `getContentView(type).collisions`.

## zod schemas

### 005 unions return the first branch that fits

Choices become `z.union` of `z.object`s, and `z.object` strips unknown keys, so
parsing returns the first branch that accepts the input:

-   a `choice` with `minOccurs="0"` has an empty `z.object({})` branch that
    accepts anything: `{ a: 'not a number' }` parses to `{}` instead of failing;
-   when one branch's members are a subset of a later one's, the later branch is
    never returned: `{ x, y }` parses to `{ x }`.

### 006 XSD patterns are used as JavaScript regular expressions

With `--zod-encode-xsd-facets` a `pattern` is copied into `new RegExp(...)`
unchanged. XSD-only syntax (`\i`, `\c`, `\p{IsBasicLatin}`, character class
subtraction like `[a-z-[aeiou]]`) is then misread, so valid values can be
rejected: `\i\c*` rejects `abc`.

### 007 facets that are not encoded

`--zod-encode-xsd-facets` encodes `length`, `minLength`, `maxLength` and
`pattern` on strings, inclusive and exclusive bounds on numbers, and
`minOccurs`/`maxOccurs` on arrays. Not encoded: `totalDigits`,
`fractionDigits` (integer types accept fractions), bounds on dates and
durations, `explicitTimezone`, `assertion`, and `minLength`/`maxLength` on
`xs:list` types.

## interpreter

### 008 not evaluated

-   Identity constraints (`unique`, `key`, `keyref`), assertions (`assert`,
    `assertion`) and type alternatives are parsed and kept as metadata.
-   Documents are not validated, and the schema itself is checked for the
    constraints that matter for interpretation, not for every constraint of the
    specification (e.g. unique particle attribution is not enforced).
-   `xsi:type` is honored by the parser for types that exist in the schema. The
    builder does not write it and serializes by the declared type, so members
    that only the derived type has are silently dropped.
-   Extending `xs:anyType` ignores the wildcard content of `anyType` itself.
