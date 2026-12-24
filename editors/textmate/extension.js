const vscode = require("vscode");
const { execFile } = require("node:child_process");

function provideDocumentFormattingEdits(document, options, token) {
  const source = document.getText();
  const version = document.version;
  return new Promise((resolve, reject) => {
    const args = document.uri.scheme === "file"
      ? ["fmt", "--stdin-filepath", document.uri.fsPath, "-"]
      : ["fmt", "-"];
    const child = execFile("blood", args, { maxBuffer: 16 * 1024 * 1024 },
      (error, text, diagnostic) => {
        cancellation.dispose();
        if (token.isCancellationRequested || document.version !== version) return resolve([]);
        if (error) return reject(new Error(diagnostic.trim() || error.message));
        if (text === source) return resolve([]);
        const range = new vscode.Range(document.positionAt(0), document.positionAt(source.length));
        resolve([vscode.TextEdit.replace(range, text)]);
      });
    const cancellation = token.onCancellationRequested(() => child.kill());
    child.stdin.on("error", error => {
      if (!token.isCancellationRequested) reject(error);
    });
    child.stdin.end(source);
  });
}

exports.activate = context => {
  context.subscriptions.push(vscode.languages.registerDocumentFormattingEditProvider(
    "blood", { provideDocumentFormattingEdits }
  ));
};
