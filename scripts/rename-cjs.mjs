import { readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const CJS_DIR = join(process.cwd(), "dist", "cjs");

function rewriteAndRename(dir) {
    for (const entry of readdirSync(dir)) {
        const fullPath = join(dir, entry);
        const stat = statSync(fullPath);
        if (stat.isDirectory()) {
            rewriteAndRename(fullPath);
            continue;
        }
        if (entry.endsWith(".js")) {
            let content = readFileSync(fullPath, "utf8");
            content = content.replace(/require\("(\.[^"]+)\.js"\)/g, 'require("$1.cjs")');
            content = content.replace(/sourceMappingURL=(.+)\.js\.map/g, "sourceMappingURL=$1.cjs.map");
            writeFileSync(fullPath, content, "utf8");
            renameSync(fullPath, fullPath.slice(0, -3) + ".cjs");
        } else if (entry.endsWith(".js.map")) {
            renameSync(fullPath, fullPath.slice(0, -7) + ".cjs.map");
        }
    }
}

rewriteAndRename(CJS_DIR);
