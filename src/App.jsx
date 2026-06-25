import { useMemo, useRef, useState } from 'react'
import './App.css'

function App() {
  const [files, setFiles] = useState([])
  const [results, setResults] = useState([])
  const [isExtracting, setIsExtracting] = useState(false)
  const [error, setError] = useState('')
  const fileInputRef = useRef(null)

  const totalSize = useMemo(
    () => files.reduce((total, file) => total + file.size, 0),
    [files],
  )

  function handleFileChange(event) {
    setError('')
    setResults([])
    setFiles(Array.from(event.target.files || []))
  }

  function clearFiles() {
    setFiles([])
    setResults([])
    setError('')

    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  async function extractNames(event) {
    event.preventDefault()

    if (files.length === 0) {
      setError('Choose one or more documents before extracting names.')
      return
    }

    const formData = new FormData()
    files.forEach((file) => formData.append('documents', file))

    setIsExtracting(true)
    setError('')

    try {
      const response = await fetch('/api/extract-names', {
        method: 'POST',
        body: formData,
      })

      const payload = await response.json()

      if (!response.ok) {
        throw new Error(payload.message || 'Name extraction failed.')
      }

      setResults(payload.results || [])
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsExtracting(false)
    }
  }

  const hasResults = results.length > 0

  return (
    <main className="app-shell">
      <section className="workspace">
        <div className="intro">
          <p className="eyebrow">OpenAI document utility</p>
          <h1>Name extractor</h1>
          <p>
            Upload documents, resumes, images, or PDFs and extract the primary
            first and last name into a clean review table.
          </p>
        </div>

        <form className="uploader" onSubmit={extractNames}>
          <label className="dropzone" htmlFor="documents">
            <input
              ref={fileInputRef}
              id="documents"
              name="documents"
              type="file"
              multiple
              onChange={handleFileChange}
              accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.txt,.md,.csv,.json,.doc,.docx,.rtf"
            />
            <span className="upload-icon" aria-hidden="true">
              ↑
            </span>
            <span className="dropzone-title">Choose documents</span>
            <span className="dropzone-copy">
              PDF, image, text, spreadsheet-style, and Word formats are accepted.
            </span>
          </label>

          <div className="actions">
            <button type="submit" disabled={isExtracting || files.length === 0}>
              {isExtracting ? 'Extracting...' : 'Extract names'}
            </button>
            <button type="button" className="secondary" onClick={clearFiles}>
              Clear
            </button>
          </div>

          {files.length > 0 && (
            <div className="file-summary">
              <div>
                <strong>{files.length}</strong>
                <span>files selected</span>
              </div>
              <div>
                <strong>{(totalSize / 1024 / 1024).toFixed(2)} MB</strong>
                <span>total size</span>
              </div>
            </div>
          )}

          {error && <p className="error">{error}</p>}
        </form>
      </section>

      <section className="results-panel" aria-label="Extracted names">
        <div className="table-header">
          <div>
            <p className="eyebrow">Results</p>
            <h2>Extracted names</h2>
          </div>
          <span>{hasResults ? `${results.length} rows` : 'No rows yet'}</span>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>File</th>
                <th>First name</th>
                <th>Last name</th>
                <th>Status</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {hasResults ? (
                results.map((result) => (
                  <tr key={`${result.fileName}-${result.firstName}-${result.lastName}`}>
                    <td>{result.fileName}</td>
                    <td>{result.firstName || '-'}</td>
                    <td>{result.lastName || '-'}</td>
                    <td>
                      <span className={`status ${result.status}`}>
                        {result.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td>{result.notes || '-'}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" className="empty-state">
                    Uploaded document names will appear here.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  )
}

export default App


// assist me to create document uploader utility app in this react project, where user can upload multiple format files, with the use of open AI API it will return first name and last name from all documents. display that first and last names in tabular fomat on the UI reactjs app.
// 
// Personal OpenAI Key