// SPDX-License-Identifier: AGPL-3.0-or-later

const filename = 'AGENTS.md'

export async function hasFolderGuide(root: FileSystemDirectoryHandle) {
  try {
    await root.getFileHandle(filename)
    return true
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotFoundError') return false
    throw error
  }
}

// Recheck under the studio's Web Lock. Even an empty file belongs to the user.
export async function installFolderGuide(root: FileSystemDirectoryHandle, folderGuide: string) {
  if (await hasFolderGuide(root)) return false

  // getFileHandle(create) can also return a file just created by another app.
  const file = await root.getFileHandle(filename, {create: true})
  const initial = await file.getFile()
  if (initial.size !== 0) return false
  const writer = await file.createWritable()
  try {
    await writer.write(folderGuide)
    const current = await file.getFile()
    if (current.size || current.lastModified !== initial.lastModified) {
      await writer.abort()
      return false
    }
    await writer.close()
    return true
  } catch (error) {
    await writer.abort().catch(() => {})
    throw error
  }
}
