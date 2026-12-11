import { LightningElement, api, track, wire } from 'lwc';
import { getRecord, getFieldValue } from "lightning/uiRecordApi";
import NAME_FIELD from "@salesforce/schema/Contact.Name";
import ACCOUNT_ID_FIELD from "@salesforce/schema/Contact.AccountId";
import ACCOUNT_NAME_FIELD from "@salesforce/schema/Contact.Account.Name";
import apex_getAccountContactRelations from "@salesforce/apex/AccountAccessController.getAccountContactRelations";
export default class AccountAccess extends LightningElement {

    @api recordId;
    timer;

    @api newUser = {
        Name: ''
    };
    @api primaryAccount = {
        Id: '',
        Name: ''
    };

    @wire(getRecord, {
        recordId: "$recordId",
        fields: [NAME_FIELD, ACCOUNT_ID_FIELD, ACCOUNT_NAME_FIELD],
    })
    contact;

    get name() {
        return getFieldValue(this.contact.data, NAME_FIELD);
    }

    get accountId() {
        return getFieldValue(this.contact.data, ACCOUNT_ID_FIELD);
    }

    get accountName() {
        return getFieldValue(this.contact.data, ACCOUNT_NAME_FIELD);
    }

    connectedCallback() {
        this.newUser.Name = this.name;
        this.primaryAccount.Id = this.accountId;
        this.primaryAccount.Name = this.accountName;
        
        this.loadACRs();
    }

    loadACRs() {
        apex_getAccountContactRelations({
            contactId: this.recordId
        }).then(result => {
            console.log('apex_getAccountContactRelations result', result);
        }).catch(error => {
            console.log('apex_getAccountContactRelations error', error);
        })
    }

    handleSearch(event) {
        const val = event.target.value;
        // Clear previous timer if it exists
        clearTimeout(this.timer);

        // Set a new timer (e.g., 300ms delay)
        this.timer = setTimeout(() => {
            console.log(`Filtering accounts by ${val}...`)
            this.filterAccounts(val);
        }, 300);
    }

    filterAccounts(val) {
        this.template.querySelectorAll('c-account-hierarchy').forEach(cmp => {
            cmp.filter(val);
        });
    }
}