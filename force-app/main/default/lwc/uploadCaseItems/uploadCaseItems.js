import { LightningElement, track, api ,wire} from 'lwc';
import {ShowToastEvent} from 'lightning/platformShowToastEvent';
import csvReadFilePrExc from '@salesforce/apex/CsvReadFileLWCCtrl.csvReadFilePrExc';
import createCaseItems from '@salesforce/apex/CsvReadFileLWCCtrl.createCaseItems';
import createCaseItemsSeed from '@salesforce/apex/CsvReadFileLWCCtrl.createCaseItemsSeed';
import { getRecord,getFieldValue  } from "lightning/uiRecordApi";
import ToR from "@salesforce/schema/Case.Type_of_Request__c";

const columnsCaseItem = [
    { label: 'Item Name', fieldName: 'Item__c' }, 
    { label: 'Quantity', fieldName: 'Quantity__c'},
    { label: 'Item Price', fieldName: 'UNIT_PRICE__c'}
    
];
const displayColumns = [
    { label: 'Item Name', fieldName: 'ItemName' }, 
    { label: 'Description', fieldName: 'Description' }, 
    { label: 'Qty', fieldName: 'Qty'},
    { label: 'Program Price', fieldName: 'ProgramPrc'},
    { label: 'Exception Price', fieldName: 'ExceptionPrc', type: 'currency'},
    { label: 'Price Change', fieldName: 'PriceChange', type: 'currency'},
    { label: 'Total $ Impact', fieldName: 'TotalImpact', type: 'currency'},
    
];
const displayColumnsSeed = [
    { label: 'Item Name', fieldName: 'ItemName' }, 
    { label: 'Description', fieldName: 'Description' }, 
    { label: 'Qty', fieldName: 'Qty'},
    { label: 'MSRP', fieldName: 'ProgramPrc', type: 'currency'},
    { label: 'Dealer Price', fieldName: 'ExceptionPrc', type: 'currency'},
    
];

const FIELDS = [ToR];


export default class UploadCaseItems extends LightningElement {
    @api recordId;
    @track error;
    @track errorMessage;
    @track columnsCaseItem = columnsCaseItem;
    @track displayColumns  = displayColumns;
    @track displayColumnsSeed  = displayColumnsSeed;
    @track raData;
    @track poData;
    @track disableButton = true;
    @track startRow = 0;
    @api id = 1;
    @api label = 'Pricing Exception Data';
    @api title;
    @api typeOfRequest;
    @api isSeed;

    @wire(getRecord, { recordId: '$recordId', fields: FIELDS})
    wiredRecord({data, error}) {
        
        if (data) {
            this.typeOfRequest = getFieldValue(data,ToR);
            if(this.typeOfRequest == 'Bike Seed'){
                this.title = 'Upload Seed Request';
                this.label = 'Seed Request Data';
                this.isSeed = true;
            }else{
                this.title = 'Upload Price Exceptions';
            }
            console.log("Value " + this.title);
        } else if (error) {
            // do something
            console.log("error retrieving field values" );
        }
    }

    // accepted parameters
    get acceptedCSVFormats() {
        return ['.csv'];
    }

    toggleSection(event) {
        let buttonid = event.currentTarget.dataset.buttonid;
        let currentsection = this.template.querySelector('[data-id="' + buttonid + '"]');
        if (currentsection.className.search('slds-is-open') == -1) {
            currentsection.className = 'slds-section slds-is-open';
        } else {
            currentsection.className = 'slds-section slds-is-close';
        }
    }

    btnClickCreateCaseItems(event){
        //will call apex to create case items based on data
        console.log('in createCaseitems');
        const theRecId = this.recordId;
        const jsonData = this.data;
        console.log('in createCaseitems, theRecId == ' + theRecId);
        console.log('in createCaseitems, jsonData == ' + JSON.stringify( jsonData));
        this.disableButton = true;//once clicked, grey out so user doesn't click again, or at least knows that the click took.
        if(this.isSeed){
            createCaseItemsSeed({parentId : theRecId, data : JSON.stringify( jsonData)})
            .then(result => {
                window.console.log('result ===> '+result);
                window.console.log('result ===> ' + JSON.stringify(result));
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: 'Success!!',
                        message: 'Case Items are created according to the CSV file upload!!!',
                        variant: 'Success',
                    }),
                );
            })
            .catch(error => {
                this.error = error;
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: 'Error!!',
                        message: JSON.stringify(error),
                        variant: 'error',
                    }),
                );     
            })
        }else{
            createCaseItems({parentId : theRecId, data : JSON.stringify( jsonData)})
            .then(result => {
                window.console.log('result ===> '+result);
                window.console.log('result ===> ' + JSON.stringify(result));
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: 'Success!!',
                        message: 'Case Items are created according to the CSV file upload!!!',
                        variant: 'Success',
                    }),
                );
            })
            .catch(error => {
                this.error = error;
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: 'Error!!',
                        message: JSON.stringify(error),
                        variant: 'error',
                    }),
                );     
            })
        }
        
         
    }
    
    checkboxChanged(event){
        console.log('event.target.label == ' + event.target.label);
        console.log('event.target.checked == ' + event.target.checked );
        
      if (event.target.checked == true){
        this.startRow = 1;
      }else{
        this.startRow = 0;
      }
    }

    uploadFileHandler(event) {
        // Get the list of records from the uploaded files
        console.log('event.target.label == ' + event.target.label);
        console.log('event.target.accept == ' + event.target.accept);
        const uploadedFiles = event.detail.files;
        const theRecId = event.target.recordId; //'5005600000AdHpRAAV';
      
        console.log('in uploadFileHandler, the recordId == ' + theRecId);

        // calling apex class csvFileread method
    //    csvFileRead({contentDocumentId : uploadedFiles[0].documentId, parentId : theRecId})
    //first read file and display for review, then present a submit button.
   
        csvReadFilePrExc({contentDocumentId : uploadedFiles[0].documentId, parentId : theRecId, startRow : this.startRow})
        .then(result => {
            window.console.log('result ===> '+result);
            window.console.log('result ===> ' + JSON.stringify(result));
            this.data = result;
            this.recordId = theRecId;
            this.errorMessage = '';
            console.log('in uploadFileHandler,this.recordId == ' + this.recordId);
            this.disableButton = false;
            this.dispatchEvent(
                new ShowToastEvent({
                    title: 'Success!!',
                    message: 'File uploaded. Review data before clicking "create" to create the case items.',
                    variant: 'Success',
                }),
            );
        })
        .catch(error => {
            this.error = error;
            let errormessage = 'error';
            if ( error.body.message) {
                errormessage =error.body.message;
                this.errorMessage = error.body.message;
            }
            this.dispatchEvent(
                new ShowToastEvent({
                    title: 'Error!!',
                    message: errormessage,
                    variant: 'error',
                }),
            );     
        })

    }
}