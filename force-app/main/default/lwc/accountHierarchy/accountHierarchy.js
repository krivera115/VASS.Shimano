import { LightningElement, api, wire } from "lwc";
import { getRecord, getFieldValue } from "lightning/uiRecordApi";
import NAME_FIELD from "@salesforce/schema/Account.Name";
import OWNER_NAME_FIELD from "@salesforce/schema/Account.Owner.Name";
import apex_getChildAccounts from "@salesforce/apex/AccountAccessController.getChildAccounts";

export default class Example extends LightningElement {

    @api recordId;
    @api canView = false;
    childAccounts = [];
    displayedAccounts = [];
    isLoading = false;

    @wire(getRecord, {
        recordId: "$recordId",
        fields: [NAME_FIELD],
        optionalFields: [OWNER_NAME_FIELD],
    })
    account;

    connectedCallback() {
        this.isLoading = true;
        console.log('recordId: ', this.recordId);
        this.getChildAccounts();
    }

    get name() {
        return getFieldValue(this.account.data, NAME_FIELD);
    }

    get owner() {
        return getFieldValue(this.account.data, OWNER_NAME_FIELD);
    }

    getChildAccounts() {
        apex_getChildAccounts({
            accountId: this.recordId
        }).then(result => {
            console.log('apex_getChildAccounts result: ', result);
            this.childAccounts = [...result];
            this.displayedAccounts = [...result];
            this.isLoading = false;
        }).catch(error => {
            console.log('apex_getChildAccounts error: ', error);
            this.isLoading = false;
        });
    }

    @api
    filter(val) {
        if (val == null) {
            this.displayedAccounts = [...this.childAccounts];
        } else {
            this.displayedAccounts = [...this.childAccounts.filter(x => x.Name.includes(val))];
        }

        this.template.querySelectorAll('c-account-hierarchy').forEach(cmp => {
            cmp.filter(val);
        });
    }
}