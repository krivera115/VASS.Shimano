/**
 * Package Intake dock scan page.
 *
 * - One scan field, focused on load and after every result. Enter submits (scanners send Enter).
 * - Scans that arrive while a call is in flight are queued and run in order. The field stays
 *   enabled on purpose: a disabled field would drop the scanner's keystrokes, so nothing could queue.
 * - The same tracking number submitted twice within 2 seconds is ignored (a scanner that fires twice).
 * - Prompts replace the scan field until answered or cancelled: a Case # / RA # for an unknown number
 *   (with "Not on box"), and the department pick for no match or a closed Case.
 * - Session list, newest first, client only (clears on reload). A toast only for ERROR.
 */
import { LightningElement, wire } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import scan from '@salesforce/apex/PackageIntakeController.scan';
import matchReference from '@salesforce/apex/PackageIntakeController.matchReference';
import sendToDepartment from '@salesforce/apex/PackageIntakeController.sendToDepartment';
import getDepartments from '@salesforce/apex/PackageIntakeController.getDepartments';

export const DOUBLE_FIRE_MS = 2000;

const MODE_SCAN = 'scan';
const MODE_REFERENCE = 'reference';
const MODE_DEPARTMENT = 'department';

const NOT_SAVED = 'NOT_SAVED';

/** Badge text and style per outcome. The text carries the meaning, not only the colour. */
const OUTCOMES = {
    RECEIVED: { label: 'Received', badgeClass: 'slds-badge slds-theme_success' },
    RECEIVED_WITH_WARNING: { label: 'Received - check', badgeClass: 'slds-badge slds-theme_warning' },
    ALREADY_RECEIVED: { label: 'Already received', badgeClass: 'slds-badge slds-badge_inverse' },
    // Own class (see .css): slds-theme_alt-inverse rendered grey on a badge in this org.
    SENT_TO_DEPARTMENT: { label: 'Sent to department', badgeClass: 'slds-badge badge-sent' },
    ERROR: { label: 'Error', badgeClass: 'slds-badge slds-theme_error' },
    [NOT_SAVED]: { label: 'Not saved', badgeClass: 'slds-badge slds-badge_lightest' }
};

/** A readable message from an Apex or wire error. */
export function reduceError(error) {
    if (!error) {
        return 'Unknown error.';
    }
    if (Array.isArray(error.body)) {
        return error.body.map((e) => e.message).join(', ');
    }
    if (error.body && typeof error.body.message === 'string') {
        return error.body.message;
    }
    return typeof error.message === 'string' ? error.message : 'Unknown error.';
}

export default class PackageIntakeScan extends LightningElement {
    mode = MODE_SCAN;
    busy = false;
    queue = [];
    rows = [];
    pending; // { trackingNumber, message, relatedClosedCaseId, closedCaseNumber }
    reference = '';
    department;
    note = '';
    departmentOptions = [];
    departmentsError;
    announcement = '';

    lastSubmit; // { key, at } for the double-fire guard
    rowKey = 0;
    focusPending = true;

    @wire(getDepartments)
    wiredDepartments({ data, error }) {
        if (data) {
            this.departmentOptions = data.map((option) => ({ label: option.label, value: option.value }));
            this.departmentsError = undefined;
        } else if (error) {
            this.departmentOptions = [];
            this.departmentsError = reduceError(error);
        }
    }

    // ------------------------------------------------------------------ view state

    get isScanMode() {
        return this.mode === MODE_SCAN;
    }
    get isReferenceMode() {
        return this.mode === MODE_REFERENCE;
    }
    get isDepartmentMode() {
        return this.mode === MODE_DEPARTMENT;
    }
    get hasRows() {
        return this.rows.length > 0;
    }
    get isClosedCasePrompt() {
        return Boolean(this.pending && this.pending.closedCaseNumber);
    }
    get sendDisabled() {
        return this.busy || !this.department;
    }
    get findDisabled() {
        return this.busy || !(this.reference || '').trim();
    }
    get workingText() {
        return this.queue.length > 0 ? `Working... ${this.queue.length} more waiting.` : 'Working...';
    }

    renderedCallback() {
        if (!this.focusPending) {
            return;
        }
        const target = this.template.querySelector('[data-focus]');
        if (target && typeof target.focus === 'function') {
            target.focus();
            this.focusPending = false;
        }
    }

    requestFocus() {
        this.focusPending = true;
    }

    // ------------------------------------------------------------------ scan field

    handleScanKeyDown(event) {
        if (event.key !== 'Enter') {
            return;
        }
        event.preventDefault();
        const value = event.target.value;
        event.target.value = '';
        this.submitScan(value);
    }

    submitScan(raw) {
        const value = (raw || '').trim();
        if (!value) {
            return;
        }
        const key = value.replace(/\s+/g, '').toUpperCase();
        const now = Date.now();
        if (this.lastSubmit && this.lastSubmit.key === key && now - this.lastSubmit.at < DOUBLE_FIRE_MS) {
            return; // scanner double fire
        }
        this.lastSubmit = { key, at: now };
        this.queue = [...this.queue, value];
        this.drain();
    }

    drain() {
        if (this.busy || this.mode !== MODE_SCAN || this.queue.length === 0) {
            return;
        }
        const [next, ...rest] = this.queue;
        this.queue = rest;
        this.call(() => scan({ trackingNumber: next }), next);
    }

    async call(apexCall, trackingNumber) {
        this.busy = true;
        let result;
        try {
            result = await apexCall();
        } catch (error) {
            result = { outcome: 'ERROR', trackingNumber, message: reduceError(error) };
        }
        this.busy = false;
        this.handleResult(result, trackingNumber);
    }

    handleResult(result, trackingNumber) {
        const r = result || { outcome: 'ERROR', message: 'No response from the server.' };
        const tn = r.trackingNumber || trackingNumber;
        if (r.outcome === 'NEED_REFERENCE') {
            this.pending = { trackingNumber: tn, message: r.message };
            this.reference = '';
            this.mode = MODE_REFERENCE;
            this.announce(r.message);
            this.requestFocus();
            return;
        }
        if (r.outcome === 'CLOSED_CASE') {
            this.pending = {
                trackingNumber: tn,
                message: r.message,
                relatedClosedCaseId: r.caseId,
                closedCaseNumber: r.caseNumber
            };
            this.openDepartmentPrompt();
            this.announce(r.message);
            return;
        }
        this.addRow(r, tn);
        this.backToScan();
    }

    // ------------------------------------------------------------------ prompts

    handleReferenceInput(event) {
        this.reference = event.target.value;
    }

    handleReferenceKeyDown(event) {
        if (event.key === 'Enter') {
            event.preventDefault();
            this.reference = event.target.value;
            this.submitReference();
        }
    }

    submitReference() {
        const reference = (this.reference || '').trim();
        if (!reference || this.busy) {
            return;
        }
        const trackingNumber = this.pending.trackingNumber;
        this.call(() => matchReference({ trackingNumber, reference }), trackingNumber);
    }

    handleNotOnBox() {
        this.openDepartmentPrompt();
    }

    openDepartmentPrompt() {
        this.department = undefined;
        this.note = '';
        this.mode = MODE_DEPARTMENT;
        this.requestFocus();
    }

    handleDepartmentChange(event) {
        this.department = event.detail.value;
    }

    handleNoteChange(event) {
        this.note = event.detail ? event.detail.value : event.target.value;
    }

    submitDepartment() {
        if (this.sendDisabled) {
            return;
        }
        const p = this.pending;
        const params = {
            trackingNumber: p.trackingNumber,
            department: this.department,
            note: this.note,
            relatedClosedCaseId: p.relatedClosedCaseId || null
        };
        this.call(() => sendToDepartment(params), p.trackingNumber);
    }

    handleCancel() {
        this.addRow({ outcome: NOT_SAVED, message: 'Cancelled: nothing was saved for this box.' }, this.pending.trackingNumber);
        this.backToScan();
    }

    backToScan() {
        this.pending = undefined;
        this.reference = '';
        this.department = undefined;
        this.note = '';
        this.mode = MODE_SCAN;
        this.requestFocus();
        this.drain();
    }

    // ------------------------------------------------------------------ session list

    /**
     * "Already received" is written on the server in the user's Salesforce time zone. Rebuild it from
     * receivedOn in the browser's time zone, so it matches the Time column.
     */
    alreadyReceivedMessage(r) {
        const when = r.receivedOn ? new Date(r.receivedOn) : null;
        if (!when || Number.isNaN(when.getTime())) {
            return r.message;
        }
        const on = r.caseNumber ? ` on Case ${r.caseNumber}` : '';
        const by = r.receivedBy ? ` by ${r.receivedBy}` : '';
        return `Already received${on} ${when.toLocaleString()}${by}.`;
    }

    addRow(r, trackingNumber) {
        const meta = OUTCOMES[r.outcome] || OUTCOMES.ERROR;
        const message = r.outcome === 'ALREADY_RECEIVED' ? this.alreadyReceivedMessage(r) : r.message;
        const row = {
            key: ++this.rowKey,
            time: new Date().toLocaleTimeString(),
            trackingNumber,
            outcome: r.outcome,
            label: meta.label,
            badgeClass: meta.badgeClass,
            caseNumber: r.caseNumber,
            caseUrl: r.caseId ? `/lightning/r/Case/${r.caseId}/view` : null,
            message
        };
        this.rows = [row, ...this.rows];
        this.announce(`${meta.label}. ${trackingNumber || ''}. ${message || ''}`);
        if (r.outcome === 'ERROR') {
            this.dispatchEvent(
                new ShowToastEvent({ title: 'Box not saved', message: r.message || 'Error', variant: 'error' })
            );
        }
    }

    announce(text) {
        this.announcement = text || '';
    }
}