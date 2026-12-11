import { LightningElement, api, track } from "lwc";

export default class InventoryLineItem extends LightningElement {
    @api lineItem;
    /** Whether the component has unsaved changes. */
    qty;
    @track confirmDelete = false;
    @track isModified = false;
    @track qtyBoxFocused = false;
    @track bothIsModAndQtyBoxFocused = false;
    @track justQtyBoxF = false;
   
    lastQty = -1; //will hold last value when qtyFocused event raised
    modMessage = "";
    changeMap = new Map(); //track qty changes that will be used to send updates to SF when user clicks update

    /** Handles qty input change. */
    handleQtyChange(evt) {
        //const theId = evt.target.dataset.id;
        // let value = parseInt(evt.detail.value.trim(), 10);
        let value = parseInt(evt.target.value.trim(), 10);
        if (!Number.isInteger(value)) {
            value = 0;
            this.modMessage = "Enter a quantity.";
            this.isModified = false;
        } else {
            this.modMessage = "Tap Check to Save.";
            //should'tn set isMOdified until we have a value.
            this.isModified = true;
        }
        this.qty = value;
        this.bothIsModAndQtyBoxFocused = true;
        this.justQtyBoxF = false;
        // eslint-disable-next-line no-console
        console.log("handleQtyChange evt...");
        // eslint-disable-next-line no-console
        console.log(evt);
        // this.changeMap.set(theId,value);   
    }

    /** Fires event to update the Inventory_Line_Item__c SObject.  */
    saveInventoryItem() {
        const event = new CustomEvent("inventoryitemchange", {
            detail: Object.assign({}, { id: this.lineItem.id }, { qty: this.qty })
        });
        this.lastQty = -1; //reset
        this.dispatchEvent(event);
        this.isModified = false;
        this.qtyBoxFocused = false;
        this.bothIsModAndQtyBoxFocused = false;
        this.justQtyBoxF = false;
        this.focusOnUPC();
    }

    undoQtyChange(evt) {
        this.qtyBoxFocused = false;
        this.isModified = false;
        this.bothIsModAndQtyBoxFocused = false;
        this.justQtyBoxF = false;

        this.qty = this.lastQty;
        this.template
            .querySelectorAll('[data-element="qtyBox"]')
            .forEach((element) => {
                element.value = this.qty;
            });
        this.lastQty = -1; //reset
        this.focusOnUPC();
    }
    handleQtyFocus(evt) {
        //want to save the current qty
        //when user taps undo we restore value.
        this.qtyBoxFocused = true;
        if (this.isModified) {
            this.bothIsModAndQtyBoxFocused = true;
        } else {
            this.justQtyBoxF = true;
        }
        if (this.lastQty == -1) {
            this.lastQty = this.lineItem.Quantity__c;
        }
    }

    confirmDeleteInventory() {
        this.confirmDelete = true;
    }

    cancelDeleteInventoryItem() {
        this.confirmDelete = false; // that's all...
        this.focusOnUPC();
    }
    deleteInventoryItem() {
        this.confirmDelete = false;
        const event = new CustomEvent("inventoryitemdelete", {
            detail: { id: this.lineItem.id }
        });
        this.dispatchEvent(event);
        this.focusOnUPC();
    }
    focusOnUPC() {
        // eslint-disable-next-line no-console
        console.log("In focusOnUPC");
        const event = new CustomEvent("upcfocus");
        this.dispatchEvent(event);
    }
}