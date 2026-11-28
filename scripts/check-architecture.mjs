import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = fileURLToPath(new URL('../', import.meta.url));
const normalize = (value) => value.split(path.sep).join('/');
const violations = [];
let checked = 0;

async function sourceFiles(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await sourceFiles(target)));
    else if (/\.[cm]?[jt]sx?$/.test(entry.name)) files.push(target);
  }
  return files;
}

function imports(source) {
  const values = [];
  function visit(node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    )
      values.push(node.moduleSpecifier.text);
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const argument = node.arguments[0];
      if (argument && ts.isStringLiteral(argument)) values.push(argument.text);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return values;
}

for (const project of ['packages/ui', 'apps/home', 'apps/market']) {
  const projectRoot = path.join(root, project);
  const configPath = path.join(projectRoot, 'tsconfig.json');
  const config = ts.readConfigFile(configPath, ts.sys.readFile);
  if (config.error) throw new Error(`Cannot read ${configPath}`);
  const { options, errors } = ts.parseJsonConfigFileContent(config.config, ts.sys, projectRoot);
  if (errors.length) throw new Error(`Invalid TypeScript configuration: ${project}`);
  for (const file of await sourceFiles(path.join(projectRoot, 'src'))) {
    const from = normalize(path.relative(root, file));
    const source = ts.createSourceFile(
      file,
      await readFile(file, 'utf8'),
      ts.ScriptTarget.Latest,
      true,
    );
    checked++;
    for (const specifier of imports(source)) {
      const resolved = ts.resolveModuleName(specifier, file, options, ts.sys).resolvedModule;
      const to = resolved ? normalize(path.relative(root, resolved.resolvedFileName)) : specifier;
      let reason;
      if (
        project === 'packages/ui' &&
        (to.startsWith('apps/') || /^@poe2-page\/(home|market)/.test(specifier))
      ) {
        reason = '共享 UI 不得依赖应用或业务代码';
      } else if (
        project.startsWith('apps/') &&
        to.startsWith('apps/') &&
        !to.startsWith(project + '/')
      ) {
        reason = '应用前端不得直接依赖另一应用；提取共享包或通过公开接口交互';
      } else if (project === 'apps/home') {
        if (
          /^apps\/home\/src\/(components|hooks|lib|types)\//.test(from) &&
          /^apps\/home\/src\/(features|pages|app)\//.test(to)
        ) {
          reason = '通用层不得反向依赖业务模块、页面或路由';
        } else if (
          from.startsWith('apps/home/src/features/') &&
          /^apps\/home\/(server\/|src\/(pages|app)\/)/.test(to)
        ) {
          reason = '业务模块不得依赖页面、路由或服务端';
        }
      }
      if (reason) violations.push(`${from} → ${to}: ${reason}`);
    }
  }
}

if (violations.length) {
  console.error(violations.join('\n'));
  process.exitCode = 1;
} else console.log(`Architecture boundaries passed (${checked} source files).`);
