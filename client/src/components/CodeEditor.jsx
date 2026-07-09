import React from 'react';
import Editor from '@monaco-editor/react';

export default function CodeEditor({ code, onChange, language, onLanguageChange }) {
  return (
    <div className="code-editor-component" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div className="editor-control-bar">
        <select value={language} onChange={onLanguageChange} className="language-select">
          <option value="cpp">C++ (g++)</option>
          <option value="python">Python 3</option>
          <option value="javascript">JavaScript (Node)</option>
        </select>
      </div>

      <div className="editor-container" style={{ flexGrow: 1, minHeight: '400px' }}>
        <Editor
          height="100%"
          language={language === 'cpp' ? 'cpp' : language === 'python' ? 'python' : 'javascript'}
          theme="vs-dark"
          value={code}
          onChange={(value) => onChange(value || '')}
          options={{
            fontSize: 14,
            minimap: { enabled: false },
            automaticLayout: true,
          }}
        />
      </div>
    </div>
  );
}
