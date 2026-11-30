#!/usr/bin/env node
// Installs a packed typexsd tarball into an empty project and uses it the way a
// user would: the CLI, the published type declarations, and the runtime.
//
// Usage: node smoke-package.mjs <typexsd-x.y.z.tgz>

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";

const out = text => process.stdout.write(`${text}\n`);

const fail = message => {
	out(`::error title=package smoke test::${message}`);
	process.exit(1);
};

const [tarball] = process.argv.slice(2);
if (!tarball) {
	out("usage: smoke-package.mjs <typexsd-x.y.z.tgz>");
	process.exit(2);
}

const dir = mkdtempSync(join(tmpdir(), "typexsd-smoke-"));
const run = (command, args) => {
	try {
		execFileSync(command, args, { cwd: dir, stdio: "inherit" });
	} catch {
		fail(`\`${[command, ...args].join(" ")}\` failed (see output above)`);
	}
};

writeFileSync(join(dir, "package.json"), '{ "private": true }\n');
out(`Installing ${tarball} into ${dir}`);
run("npm", ["install", "--no-audit", "--no-fund", resolve(tarball)]);

writeFileSync(
	join(dir, "schema.xsd"),
	`<?xml version="1.0" encoding="UTF-8"?>
<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema">
	<xs:element name="order">
		<xs:complexType>
			<xs:sequence>
				<xs:element name="customer" type="xs:string"/>
				<xs:element name="item" maxOccurs="unbounded">
					<xs:complexType>
						<xs:attribute name="sku" type="xs:string" use="required"/>
						<xs:attribute name="quantity" type="xs:int" use="required"/>
					</xs:complexType>
				</xs:element>
			</xs:sequence>
			<xs:attribute name="id" type="xs:int" use="required"/>
		</xs:complexType>
	</xs:element>
</xs:schema>
`,
);

out("CLI: typexsd generate");
const bin = join(dir, "node_modules", ".bin");
run(join(bin, "typexsd"), [
	"generate",
	"schema.xsd",
	"--out",
	"interfaces.ts",
	"--strict",
]);
if (!readFileSync(join(dir, "interfaces.ts"), "utf8").includes("interface"))
	fail("typexsd generate did not write any interface");

out("Types: compile a consumer against the published declarations");
writeFileSync(
	join(dir, "consumer.ts"),
	`import { createBuilder, createParser } from "typexsd";
import type { Schema } from "./interfaces";

const data: Schema = {
	order: { id: 7, customer: "Ada", item: [{ sku: "A-1", quantity: 2 }] },
};
const xml: string = createBuilder("schema.xsd")(data, "order");
const order: Schema["order"] = createParser<Schema["order"]>("schema.xsd")(xml);
export { order };
`,
);
run(join(bin, "tsc"), [
	"--noEmit",
	"--strict",
	"--module",
	"commonjs",
	"--moduleResolution",
	"node",
	"--target",
	"es2021",
	"consumer.ts",
]);

out("Runtime: build XML from an object and parse it back");
const typexsd = createRequire(join(dir, "package.json"))("typexsd");
const schema = join(dir, "schema.xsd");
const order = {
	id: 7,
	customer: "Ada",
	item: [
		{ sku: "A-1", quantity: 2 },
		{ sku: "B-2", quantity: 1 },
	],
};
const xml = typexsd.createBuilder(schema)({ order }, "order");
const parsed = typexsd.createParser(schema)(xml);
if (!isDeepStrictEqual(parsed, order))
	fail(
		`round trip changed the data:\n${xml}\n${JSON.stringify(parsed, null, 2)}`,
	);

out(`typexsd package works on Node ${process.version}.`);
