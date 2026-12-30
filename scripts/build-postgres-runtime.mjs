// Compile the existing domain rules for an asynchronous database without a
// second hand-maintained business implementation. Generated files are ignored.
import ts from "typescript";
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { resolve, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = resolve(root, "server"),
  outputRoot = resolve(sourceRoot, "postgres-runtime");
const files = [
  ...readdirSync(sourceRoot).filter(
    (name) => name.endsWith(".mjs") && name !== "index.mjs",
  ),
  "adapters/repository.mjs",
  "adapters/hosted-review-identity.mjs",
  "adapters/test-identity.mjs",
].filter((name) => !name.startsWith("postgres"));
const models = {
  repo: ["ReviewRepository"],
  repository: ["ReviewRepository"],
  app: ["ReviewApplication"],
  identity: ["HostedReviewIdentity", "LocalTestIdentity"],
  records: ["BillingRepository", "DirectBillingRecords", "CartBillingRecords"],
  billing: ["BillingService", "DirectBillingService", "CartBillingService"],
  cartBilling: ["CartBillingService"],
  contacts: ["ContactsService"],
  cart: ["CartService"],
  direct: ["DirectService"],
  media: ["MediaService"],
  studio: ["StudioService"],
  composition: ["CompositionDrafts"],
  invitations: ["InvitationService"],
  auth: ["AuthService"],
  vault: ["VaultService"],
  cardDrafts: ["CardDraftService"],
};
const asyncMethods = new Set([
  "ReviewRepository.one",
  "ReviewRepository.all",
  "ReviewRepository.run",
  "ReviewRepository.transaction",
  "ReviewRepository.persistArtwork",
  "ReviewRepository.readArtwork",
]);
const asyncFunctions = new Set();
const injected = new Set(["premiumStatus", "claimArtwork", "replaceCover", "canDeliver", "revalidate", "rateLimit"]);
const getters = new Set();
const units = files.map((name) => ({
  name,
  source: ts.createSourceFile(
    name,
    readFileSync(resolve(sourceRoot, name), "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  ),
}));
const records = [];
const fnRecords = new Map();
const callable = (node) =>
  ts.isFunctionDeclaration(node) ||
  ts.isFunctionExpression(node) ||
  ts.isArrowFunction(node) ||
  ts.isMethodDeclaration(node) ||
  ts.isGetAccessorDeclaration(node) ||
  ts.isConstructorDeclaration(node);
function scan(node, unit, owner = "") {
  if (ts.isClassDeclaration(node)) owner = node.name.text;
  if (callable(node)) {
    const name =
      node.name?.text ||
      (ts.isVariableDeclaration(node.parent)
        ? node.parent.name.getText(unit.source)
        : "");
    const record = {
      node,
      unit,
      owner,
      name,
      async: !!node.modifiers?.some(
        (m) => m.kind === ts.SyntaxKind.AsyncKeyword,
      ),
    };
    records.push(record);
    fnRecords.set(node, record);
  }
  ts.forEachChild(node, (child) => scan(child, unit, owner));
}
for (const unit of units) scan(unit.source, unit);
function methodKey(owner, name) {
  return owner + "." + name;
}
function inherited(owner, name) {
  return (
    asyncMethods.has(methodKey(owner, name)) ||
    (["DirectBillingService","CartBillingService"].includes(owner) &&
      asyncMethods.has(methodKey("BillingService", name)))
  );
}
function receiverModels(expression, owner) {
  if (expression.kind === ts.SyntaxKind.ThisKeyword) return [owner];
  if (expression.kind === ts.SyntaxKind.SuperKeyword && ["DirectBillingService","CartBillingService"].includes(owner)) return ["BillingService"];
  if (ts.isIdentifier(expression)) return models[expression.text] || [];
  if (ts.isPropertyAccessExpression(expression))
    return models[expression.name.text] || [];
  return [];
}
function getterAsync(node, owner) {
  return (
    ts.isPropertyAccessExpression(node) &&
    receiverModels(node.expression, owner).some((model) =>
      getters.has(methodKey(model, node.name.text)),
    )
  );
}
function callAsync(node, owner) {
  if (!ts.isCallExpression(node)) return false;
  const e = node.expression;
  if (ts.isIdentifier(e)) return asyncFunctions.has(e.text);
  if (ts.isPropertyAccessExpression(e)) {
    if (
      injected.has(e.name.text) &&
      (e.expression.kind === ts.SyntaxKind.ThisKeyword ||
        receiverModels(e.expression, owner).length ||
        (ts.isIdentifier(e.expression) && ["actor", "services"].includes(e.expression.text)))
    )
      return true;
    return receiverModels(e.expression, owner).some((model) =>
      inherited(model, e.name.text),
    );
  }
  return false;
}
const arrayMethods = new Set([
  "map",
  "flatMap",
  "filter",
  "some",
  "every",
  "find",
  "findIndex",
  "forEach",
  "reduce",
]);
function callbackAsync(node) {
  if (!node) return false;
  if (callable(node)) return fnRecords.get(node)?.async;
  if (ts.isIdentifier(node))
    return asyncFunctions.has(node.text) || node.text === "map";
  if (ts.isConditionalExpression(node))
    return callbackAsync(node.whenTrue) || callbackAsync(node.whenFalse);
  return false;
}
function asyncArray(node) {
  return (
    ts.isCallExpression(node) &&
    ts.isPropertyAccessExpression(node.expression) &&
    arrayMethods.has(node.expression.name.text) &&
    callbackAsync(node.arguments[0])
  );
}
function hasAsync(node, owner) {
  if (!node) return false;
  if (callable(node)) return false;
  if (
    ts.isAwaitExpression(node) ||
    callAsync(node, owner) ||
    getterAsync(node, owner) ||
    asyncArray(node)
  )
    return true;
  let found = false;
  ts.forEachChild(node, (child) => {
    if (hasAsync(child, owner)) found = true;
  });
  return found;
}
for (let pass = 0; pass < 100; pass++) {
  let changed = false;
  for (const record of records) {
    // PostgreSQL repository construction and primitive queries use a dedicated
    // adapter; never replay SQLite migrations from an HTTP request.
    if (
      record.owner === "ReviewRepository" &&
      ts.isConstructorDeclaration(record.node)
    )
      continue;
    if (!record.async && hasAsync(record.node.body, record.owner)) {
      record.async = true;
      changed = true;
    }
    if (!record.async) continue;
    if (ts.isConstructorDeclaration(record.node))
      throw new Error(
        "Async constructor requires an explicit adapter: " + record.owner,
      );
    if (record.name) {
      const target =
        ts.isMethodDeclaration(record.node) ||
        ts.isGetAccessorDeclaration(record.node)
          ? asyncMethods
          : asyncFunctions;
      const key =
        target === asyncMethods
          ? methodKey(record.owner, record.name)
          : record.name;
      if (!target.has(key)) {
        target.add(key);
        changed = true;
      }
      if (ts.isGetAccessorDeclaration(record.node)) getters.add(key);
    }
  }
  // Named mapping callbacks can be conditional values rather than arrows.
  for (const unit of units) {
    const visit = (node) => {
      if (
        ts.isVariableDeclaration(node) &&
        ts.isIdentifier(node.name) &&
        callbackAsync(node.initializer) &&
        !asyncFunctions.has(node.name.text)
      ) {
        asyncFunctions.add(node.name.text);
        changed = true;
      }
      ts.forEachChild(node, visit);
    };
    visit(unit.source);
  }
  if (!changed) break;
  if (pass === 99) throw new Error("Async dependency graph did not converge");
}

const printer = ts.createPrinter({ newLine: ts.NewLineKind.LineFeed });
const bodyFrom = (code) =>
  ts.createSourceFile(
    "bridge.mjs",
    code,
    ts.ScriptTarget.Latest,
    false,
    ts.ScriptKind.JS,
  ).statements[0].body;
for (const unit of units) {
  const transformer = (context) => {
    const f = context.factory;
    const awaited = (expression) => f.createAwaitExpression(expression);
    const visit = (node, owner = "", functionAsync = false) => {
      if (ts.isClassDeclaration(node)) owner = node.name.text;
      if (
        unit.name === "adapters/repository.mjs" &&
        ts.isConstructorDeclaration(node)
      ) {
        return f.updateConstructorDeclaration(
          node,
          node.modifiers,
          [
            f.createParameterDeclaration(undefined, undefined, "db"),
            f.createParameterDeclaration(
              undefined,
              undefined,
              "options",
              undefined,
              undefined,
              f.createObjectLiteralExpression(),
            ),
          ],
          bodyFrom(
            "function bridge(){ this.db=db; this.key=options.key; this.artworkStore=options.artworkStore; this.artistRelease=options.artistRelease; this.clock=options.clock || (()=>new Date()); this.passwordHasher=options.passwordHasher || ((password,salt)=>scryptSync(password,salt,64).toString('hex')); }",
          ),
        );
      }
      if (
        unit.name === "adapters/repository.mjs" &&
        ts.isMethodDeclaration(node) &&
        ["one", "all", "run", "transaction"].includes(node.name.text)
      ) {
        const name = node.name.text;
        return f.updateMethodDeclaration(
          node,
          [f.createModifier(ts.SyntaxKind.AsyncKeyword)],
          node.asteriskToken,
          node.name,
          node.questionToken,
          node.typeParameters,
          node.parameters,
          node.type,
          bodyFrom(
            name === "transaction"
              ? "async function bridge(){return this.db.transaction(work);}"
              : `async function bridge(){return this.db.${name}(sql,...values);}`,
          ),
        );
      }
      const dynamicImport =
        ts.isCallExpression(node) &&
        node.expression.kind === ts.SyntaxKind.ImportKeyword &&
        ts.isStringLiteral(node.arguments[0]);
      const specifier = ts.isImportDeclaration(node)
        ? node.moduleSpecifier
        : dynamicImport
          ? node.arguments[0]
          : undefined;
      if (
        specifier &&
        ts.isStringLiteral(specifier) &&
        specifier.text.startsWith(".")
      ) {
        const target = resolve(
          dirname(resolve(sourceRoot, unit.name)),
          specifier.text,
        );
        const generated = files.some(
          (name) => resolve(sourceRoot, name) === target,
        );
        const destination = generated
          ? resolve(outputRoot, relative(sourceRoot, target))
          : target;
        let path = relative(
          dirname(resolve(outputRoot, unit.name)),
          destination,
        ).replaceAll("\\", "/");
        if (!path.startsWith(".")) path = "./" + path;
        return dynamicImport
          ? f.updateCallExpression(node, node.expression, node.typeArguments, [
              f.createStringLiteral(path),
              ...node.arguments.slice(1),
            ])
          : f.updateImportDeclaration(
              node,
              node.modifiers,
              node.importClause,
              f.createStringLiteral(path),
              node.attributes,
            );
      }
      const record = fnRecords.get(node);
      if (record) functionAsync = record.async;
      let result = ts.visitEachChild(
        node,
        (child) => visit(child, owner, functionAsync),
        context,
      );
      if (record?.async) {
        const modifiers = [
          ...(result.modifiers || []).filter(
            (m) => m.kind !== ts.SyntaxKind.AsyncKeyword,
          ),
          f.createModifier(ts.SyntaxKind.AsyncKeyword),
        ];
        if (ts.isGetAccessorDeclaration(result))
          result = f.createMethodDeclaration(
            modifiers,
            undefined,
            "async_" + result.name.text,
            undefined,
            undefined,
            [],
            undefined,
            result.body,
          );
        else if (ts.isMethodDeclaration(result))
          result = f.updateMethodDeclaration(
            result,
            modifiers,
            result.asteriskToken,
            result.name,
            result.questionToken,
            result.typeParameters,
            result.parameters,
            result.type,
            result.body,
          );
        else if (ts.isFunctionDeclaration(result))
          result = f.updateFunctionDeclaration(
            result,
            modifiers,
            result.asteriskToken,
            result.name,
            result.typeParameters,
            result.parameters,
            result.type,
            result.body,
          );
        else if (ts.isFunctionExpression(result))
          result = f.updateFunctionExpression(
            result,
            modifiers,
            result.asteriskToken,
            result.name,
            result.typeParameters,
            result.parameters,
            result.type,
            result.body,
          );
        else if (ts.isArrowFunction(result))
          result = f.updateArrowFunction(
            result,
            modifiers,
            result.typeParameters,
            result.parameters,
            result.type,
            result.equalsGreaterThanToken,
            result.body,
          );
      }
      if (getterAsync(node, owner))
        return awaited(
          f.createCallExpression(
            f.createPropertyAccessExpression(
              result.expression,
              "async_" + result.name.text,
            ),
            undefined,
            [],
          ),
        );
      if (asyncArray(node)) {
        const name = node.expression.name.text;
        return awaited(
          f.createCallExpression(
            f.createIdentifier("__async_" + name),
            undefined,
            [
              visit(node.expression.expression, owner, functionAsync),
              ...node.arguments.map((arg) => visit(arg, owner, functionAsync)),
            ],
          ),
        );
      }
      if (callAsync(node, owner) && !ts.isAwaitExpression(node.parent)) {
        if (!functionAsync && !ts.isSourceFile(node.parent))
          throw new Error(
            "Unawaited async operation outside function: " +
              unit.name +
              ":" +
              node.getText(unit.source),
          );
        return awaited(result);
      }
      return result;
    };
    return (source) => visit(source);
  };
  const transformed = ts.transform(unit.source, [transformer]);
  let output = printer.printFile(transformed.transformed[0]);
  const needed = [...output.matchAll(/\b__async_(\w+)\b/g)].map(
    (match) => match[0],
  );
  if (needed.length) {
    let helper = relative(
      dirname(resolve(outputRoot, unit.name)),
      resolve(sourceRoot, "postgres/async-arrays.mjs"),
    ).replaceAll("\\", "/");
    if (!helper.startsWith(".")) helper = "./" + helper;
    output =
      "import { " +
      [...new Set(needed)].join(", ") +
      " } from " +
      JSON.stringify(helper) +
      ";\n" +
      output;
  }
  mkdirSync(dirname(resolve(outputRoot, unit.name)), { recursive: true });
  writeFileSync(
    resolve(outputRoot, unit.name),
    "// Generated by build-postgres-runtime.mjs; edit the canonical server module.\n" +
      output,
  );
  transformed.dispose();
}
console.log(
  "Compiled PostgreSQL runtime: " +
    files.length +
    " shared modules, " +
    asyncMethods.size +
    " asynchronous methods.",
);
const migrationDirectory = resolve(sourceRoot, "postgres/migrations");
const { createHash } = await import("node:crypto");
const manifest = readdirSync(migrationDirectory)
  .filter((name) => /^\d{3}-.*\.sql$/.test(name))
  .sort()
  .map((name) => ({
    version: Number(name.slice(0, 3)),
    digest: createHash("sha256")
      .update(readFileSync(resolve(migrationDirectory, name)))
      .digest("hex"),
  }));
writeFileSync(
  resolve(outputRoot, "schema-manifest.mjs"),
  "// Generated migration checksums; no runtime DDL.\nexport const migrations = " +
    JSON.stringify(manifest) +
    ";\n",
);
