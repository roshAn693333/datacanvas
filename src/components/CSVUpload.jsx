import { useRef, useState } from 'react'
import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import {
  UploadCloud,
  FileSpreadsheet,
  X,
  CheckCircle,
} from 'lucide-react'

function CSVUpload({ onParsed, onUploaded }) {
  const fileInputRef = useRef(null)

  const [file, setFile] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState('')

  const MAX_SIZE = 10 * 1024 * 1024

  const handleFile = async (selectedFile) => {
    setError('')
    setSuccess('')
    onParsed(null)

    if (!selectedFile) return

    const filename = selectedFile.name.toLowerCase()
    const isCSV = filename.endsWith('.csv')
    const isJSON = filename.endsWith('.json')
    const isExcel = filename.endsWith('.xlsx')

    if (!isCSV && !isJSON && !isExcel) {
      setError('Please select a CSV, JSON, or XLSX file.')
      return
    }

    if (selectedFile.size > MAX_SIZE) {
      setError('File size must not exceed 10 MB.')
      return
    }

    if (selectedFile.size === 0) {
      setError('The selected file is empty.')
      return
    }

    setFile(selectedFile)
    setLoading(true)

    try {
      let fields = []
      let previewData = []

      // Parse CSV file
      if (isCSV) {
        const parsedData = await new Promise((resolve, reject) => {
          Papa.parse(selectedFile, {
            header: true,
            skipEmptyLines: 'greedy',
            complete: resolve,
            error: reject,
          })
        })

        fields = parsedData.meta.fields || []

        if (fields.length === 0) {
          throw new Error('No column headers found in this CSV.')
        }

        if (parsedData.errors.length > 0) {
          throw new Error(
            'CSV contains parsing errors. Please check the file.'
          )
        }

        previewData = parsedData.data
      }

      // Parse JSON file
      if (isJSON) {
        const jsonText = await selectedFile.text()

        let parsedJSON

        try {
          parsedJSON = JSON.parse(jsonText)
        } catch {
          throw new Error('Invalid JSON file. Please check its syntax.')
        }

        if (
          !Array.isArray(parsedJSON) ||
          parsedJSON.length === 0 ||
          parsedJSON.some(
            (record) =>
              record === null ||
              typeof record !== 'object' ||
              Array.isArray(record)
          )
        ) {
          throw new Error(
            'JSON must contain a non-empty array of objects.'
          )
        }

        fields = [
          ...new Set(
            parsedJSON.flatMap((record) => Object.keys(record))
          ),
        ]

        if (fields.length === 0) {
          throw new Error('JSON objects do not contain any columns.')
        }

        const hasNestedValues = parsedJSON.some((record) =>
          Object.values(record).some(
            (value) => value !== null && typeof value === 'object'
          )
        )

        if (hasNestedValues) {
          throw new Error(
            'Nested JSON objects and arrays are not supported yet.'
          )
        }

        previewData = parsedJSON
      }

      // Parse Excel XLSX file
      if (isExcel) {
        const arrayBuffer = await selectedFile.arrayBuffer()

        const workbook = XLSX.read(arrayBuffer, {
          type: 'array',
          cellDates: true,
        })

        const firstSheetName = workbook.SheetNames[0]

        if (!firstSheetName) {
          throw new Error(
            'Excel workbook does not contain a worksheet.'
          )
        }

        const worksheet = workbook.Sheets[firstSheetName]

        const excelRows = XLSX.utils.sheet_to_json(worksheet, {
          header: 1,
          defval: '',
          raw: false,
          blankrows: false,
        })

        if (excelRows.length < 2) {
          throw new Error(
            'Excel file must contain headers and at least one data row.'
          )
        }

        fields = excelRows[0].map((value) => String(value).trim())

        while (fields.length > 0 && !fields[fields.length - 1]) {
          fields.pop()
        }

        if (fields.length === 0 || fields.every((field) => !field)) {
          throw new Error(
            'Excel file must contain valid column headers in the first row.'
          )
        }

        previewData = excelRows.slice(1)
          .filter((row) =>
            row.slice(0, fields.length).some(
              (value) => value !== '' && value !== null && value !== undefined
            )
          )
          .map((row) => {
            const record = {}

            fields.forEach((field, index) => {
              record[field] = row[index] ?? ''
            })

            return record
          })

        if (previewData.length === 0) {
          throw new Error(
            'Excel file does not contain any data rows.'
          )
        }
      }

      // Send original file to Express with authentication cookie
      const formData = new FormData()
      formData.append('file', selectedFile)

      const response = await fetch(
        `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/datasets/upload`,
        {
          method: 'POST',
          credentials: 'include',
          body: formData,
        }
      )

      const result = await response.json()

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Dataset upload failed.')
      }

      // Display parsed preview
      onParsed({
        fileName: selectedFile.name,
        fields,
        data: previewData,
        errors: [],
      })

      // Refresh datasets in dashboard
      await onUploaded?.()

      const fileType = isExcel
        ? 'Excel'
        : isJSON
          ? 'JSON'
          : 'CSV'

      setSuccess(
        `${fileType} dataset saved successfully! ${result.dataset.rows} records stored in SQLite.`
      )
    } catch (uploadError) {
      setError(uploadError.message || 'Unable to upload dataset.')
      onParsed(null)
    } finally {
      setLoading(false)
    }
  }

  const removeFile = () => {
    setFile(null)
    setError('')
    setSuccess('')
    setLoading(false)
    onParsed(null)

    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  return (
    <section className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-5">

      <div className="mb-5">
        <h2 className="text-sm font-semibold text-white">
          Upload Dataset
        </h2>

        <p className="mt-1 text-xs text-[#737373]">
          Import your CSV, JSON, and Excel files into DataCanvas
        </p>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.json,.xlsx,text/csv,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        className="hidden"
        onChange={(event) => {
          handleFile(event.target.files[0])
        }}
      />

      {!file ? (
        <div
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault()
            handleFile(event.dataTransfer.files[0])
          }}
          onClick={() => fileInputRef.current?.click()}
          className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#444444] px-5 py-10 text-center transition-colors hover:border-white hover:bg-[#111111]"
        >
          <UploadCloud size={34} className="mb-4 text-[#A3A3A3]" />

          <p className="text-sm font-medium text-white">
            Drag and drop your CSV, JSON, or Excel file here
          </p>

          <p className="mt-2 text-xs text-[#737373]">
            or click to browse files
          </p>

          <span className="mt-4 rounded-md bg-[#1A1A1A] px-3 py-2 text-xs text-white">
            Browse Files
          </span>

          <p className="mt-3 text-xs text-[#737373]">
            CSV, JSON, and XLSX only · Maximum 10 MB
          </p>
        </div>
      ) : (
        <div className="flex items-center justify-between rounded-lg border border-[#333333] bg-[#111111] p-4">

          <div className="flex min-w-0 items-center gap-3">
            <FileSpreadsheet size={26} className="shrink-0 text-white" />

            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-white">
                {file.name}
              </p>

              <p className="text-xs text-[#737373]">
                {(file.size / (1024 * 1024)).toFixed(2)} MB
              </p>

              {loading && (
                <p className="mt-1 text-xs text-blue-400">
                  Uploading and saving to SQLite...
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={removeFile}
            disabled={loading}
            className="rounded-lg p-2 text-[#A3A3A3] hover:bg-[#262626] hover:text-white disabled:opacity-50"
            aria-label="Remove selected file"
          >
            <X size={18} />
          </button>

        </div>
      )}

      {success && (
        <div className="mt-3 flex items-start gap-2 text-sm text-green-400">
          <CheckCircle size={17} className="mt-0.5 shrink-0" />
          <p>{success}</p>
        </div>
      )}

      {error && (
        <p className="mt-3 text-sm text-red-400">
          {error}
        </p>
      )}

    </section>
  )
}

export default CSVUpload