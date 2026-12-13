'use client'
// A modal sheet: dims the window, traps focus, closes on Escape or a click
// outside, and returns focus to whatever opened it. On phones the same CSS
// (.sheetBackdrop/.sheet) turns it into a bottom sheet.
import {ModalOverlay, Modal, Dialog} from 'react-aria-components'

export default function Sheet({label, onClose, className = '', dismissable = true, children}: {label: string, onClose: () => void, className?: string, dismissable?: boolean, children: React.ReactNode}) {
  return <ModalOverlay className="sheetBackdrop" isOpen isDismissable={dismissable} onOpenChange={open => { if (!open) onClose() }}>
    <Modal className={('sheet ' + className).trim()}>
      <Dialog className="sheetDialog" aria-label={label}>{children}</Dialog>
    </Modal>
  </ModalOverlay>
}
