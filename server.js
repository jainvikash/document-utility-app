import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import express from 'express'
import multer from 'multer'
import { GoogleGenAI, Type } from '@google/genai'
import mammoth from 'mammoth'   // ✅ Added for DOCX → TXT conversion

function loadLocalEnv() {
  return fs
    .readFile('.env', 'utf8')
    .then((contents) => {
      for (const line of contents.split(/\r?\n/)) {
        const trimmed = line.trim()
        if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) {
          continue
        }

        const [key, ...valueParts] = trimmed.split('=')
        if (!process.env[key]) {
          process.env[key] = valueParts.join('=').replace(/^["']|["']$/g, '')
        }
      }
    })
    .catch(() => {})
}

await loadLocalEnv()

const app = express()
const port = Number(process.env.PORT || 3001)
const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash-lite'
const upload = multer({
  dest: path.join(os.tmpdir(), 'document-name-uploads'),
  limits: {
    fileSize: 25 * 1024 * 1024,
    files: 12,
  },
})

const apiKey = process.env.GEMINI_API_KEY
const hasConfiguredApiKey = apiKey && apiKey !== 'your_gemini_api_key_here'
const client = hasConfiguredApiKey ? new GoogleGenAI({ apiKey }) : null

const resultSchema = {
  type: Type.OBJECT,
  required: ['results'],
  properties: {
    results: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['fileName', 'firstName', 'lastName', 'status', 'notes'],
        properties: {
          fileName: { type: Type.STRING },
          firstName: { type: Type.STRING },
          lastName: { type: Type.STRING },
          status: {
            type: Type.STRING,
            enum: ['found', 'not_found', 'uncertain'],
          },
          notes: { type: Type.STRING },
        },
      },
    },
  },
}

async function removeUploadedFiles(files = []) {
  await Promise.allSettled(files.map((file) => fs.unlink(file.path)))
}

app.get('/api/health', (_request, response) => {
  response.json({ ok: true })
})

app.post('/api/extract-names', upload.array('documents', 12), async (request, response) => {
  const files = request.files || []

  try {
    if (!client) {
      response.status(500).json({
        message:
          'GEMINI_API_KEY is not configured. Add your Gemini API key to .env, then restart the API server.',
      })
      return
    }

    if (files.length === 0) {
      response.status(400).json({ message: 'Upload at least one document.' })
      return
    }

    const fileParts = await Promise.all(
      files.map(async (file) => {
        let textContent = ''
        const buffer = await fs.readFile(file.path)

        // ✅ Handle DOCX separately
        if (file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
          const { value } = await mammoth.extractRawText({ buffer })
          textContent = value
        } else {
          // For TXT and other supported formats, just use raw text
          textContent = buffer.toString('utf8')
        }

        return [
          {
            text: `Document filename: ${file.originalname}\n\n${textContent}`,
          },
        ]
      }),
    )

    const extraction = await client.models.generateContent({
      model,
      contents: {
        role: 'user',
        parts: [
          {
            text:
              'Extract only the person first name and last name from each uploaded document. If a document has multiple people, return the primary applicant, candidate, employee, patient, customer, or named subject. Do not guess when the name is not clear. Return one result per uploaded file. Preserve the uploaded filename in fileName. Use empty strings for firstName or lastName when missing.',
          },
          ...fileParts.flat(),
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: resultSchema,
      },
    })

    const parsed = JSON.parse(extraction.text)
    response.json(parsed)
  } catch (error) {
    console.error(error)
    response.status(500).json({
      message:
        error?.message ||
        'The documents could not be processed. Check the file types and try again.',
    })
  } finally {
    await removeUploadedFiles(files)
  }
})

app.listen(port, () => {
  console.log(`Document extraction API listening on http://localhost:${port}`)
})
