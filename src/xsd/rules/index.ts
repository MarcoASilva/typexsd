import type { DiagnosticBag } from "../diagnostics";
import type { XmlElement } from "../dom";
import { XSD_NS } from "../names";
import { BuildContext, buildNode } from "./engine";
import type { RawSchema } from "./raw";

// importing the rule modules registers every XSD element rule
import "./annotation";
import "./schema";
import "./declarations";
import "./types";

export { getRule, ruleNames } from "./engine";
export * from "./raw";

/**
 * Interpret the root `<xs:schema>` of a parsed document into raw components.
 * `chameleonNs` makes a no-namespace document adopt the namespace of the
 * schema that includes it.
 */
export const buildSchemaDocument = (
	root: XmlElement,
	file: string,
	diagnostics: DiagnosticBag,
	chameleonNs?: string,
): RawSchema | undefined => {
	if (root.ns !== XSD_NS || root.local !== "schema") {
		diagnostics.error(
			"not-a-schema",
			`root element is <${root.local}> (namespace "${root.ns}"), expected an XML Schema <schema>`,
			root.path,
			file,
		);
		return undefined;
	}
	const ctx = new BuildContext(file, diagnostics, chameleonNs);
	return buildNode(root, "#document", ctx) as RawSchema;
};
