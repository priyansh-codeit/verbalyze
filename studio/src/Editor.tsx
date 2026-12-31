import { useEffect, useRef } from "react";
import * as monaco from "monaco-editor/esm/vs/editor/editor.api";
import Worker from "monaco-editor/esm/vs/editor/editor.worker?worker";
import "monaco-editor/esm/vs/basic-languages/javascript/javascript.contribution";
import "monaco-editor/esm/vs/basic-languages/python/python.contribution";
import "monaco-editor/esm/vs/basic-languages/java/java.contribution";
import "monaco-editor/esm/vs/basic-languages/cpp/cpp.contribution";
(self as any).MonacoEnvironment = { getWorker: () => new Worker() };
export default function Editor({
  language,
  source,
  onChange,
}: {
  language: string;
  source: string;
  onChange: (v: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const editor = monaco.editor.create(ref.current!, {
      value: source,
      language,
      theme: "vs-dark",
      automaticLayout: true,
      minimap: { enabled: false },
      fontSize: 14,
      scrollBeyondLastLine: false,
      wordWrap: "on",
      ariaLabel: "Code editor",
    });
    editor.onDidChangeModelContent(() => onChange(editor.getValue()));
    return () => {
      const model = editor.getModel();
      editor.dispose();
      model?.dispose();
    };
  }, [language]);
  return (
    <div ref={ref} style={{ height: 310, width: "100%", overflow: "hidden" }} />
  );
}
