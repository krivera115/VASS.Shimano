import { LightningElement, track, api } from 'lwc';
import {ShowToastEvent} from 'lightning/platformShowToastEvent';
import csvReadFileRAPO from '@salesforce/apex/CsvReadFileLWCCtrlRTS.csvReadFileRAPO';
import createCaseItems from '@salesforce/apex/CsvReadFileLWCCtrlRTS.createCaseItems';


const displayColumns = [
    { label: 'Item Name', fieldName: 'ItemName' }, 
    { label: 'Description', fieldName: 'Description' }, 
    { label: 'Qty', fieldName: 'Qty'},
    { label: 'Program Price', fieldName: 'ProgramPrc', type: 'currency'},
    { label: 'Total $ Impact', fieldName: 'TotalImpact', type: 'currency'},
    
];
export default class UploadReturntoStock extends LightningElement {
    @api recordId;
    @track error;
    @track rtsErrorMessage;
    @track poErrorMessage;
    @track rtsDisplayColumns  = displayColumns;
    @track poDisplayColumns  = displayColumns;
    @track rtsData;
    @track poData;
    @track data;
    @track rtsDisableButton = true;
    @track poDisableButton = true;
    @track startRow = 0;
    @track rtsStartRow = 0;
    @track poStartRow = 0;
    @api rtsId = 1;
    @api rtsLabel = 'Return to Stock Data';
    @api poId = 2;
    @api poLabel = 'PO Data';

    toggleSection(event) {
        let buttonid = event.currentTarget.dataset.buttonid;
        console.log('buttonid ==' + buttonid);
        let currentsection = this.template.querySelector('[data-id="' + buttonid + '"]');
        if (currentsection.className.search('slds-is-open') == -1) {
            currentsection.className = 'slds-section slds-is-open';
        } else {
            currentsection.className = 'slds-section slds-is-close';
        }
    }
    // accepted parameters
    get acceptedCSVFormats() {
        return ['.csv'];
    }

    btnClickRTSDetailsCreateCaseItems(event){
        console.log('in btnClickRTSDetailsCreateCaseItems');
        console.log('in btnClickRTSDetailsCreateCaseItems, rtsData == ' + JSON.stringify(this.rtsData));
        this.data = this.rtsData;
        console.log('in btnClickRTSDetailsCreateCaseItems, this.data == ' + JSON.stringify(this.data));
        this.btnClickCreateCaseItems(event,'rts');
    }


    btnClickPODetailsCreateCaseItems(event){
        console.log('in btnClickPODetailsCreateCaseItems');
        this.data = this.poData;
       this.btnClickCreateCaseItems(event,'po');
    }
    
    btnClickCreateCaseItems(event,uploadType){
        //will call apex to create case items based on data
        console.log('in btnClickCreateCaseItems');
        const theRecId = this.recordId;
        const jsonData = this.data;
        console.log('in createCaseitems, theRecId == ' + theRecId);
      //  console.log('in createCaseitems, jsonData == ' + JSON.stringify( jsonData));
        console.log("this.rtsDisableButton == " + this.rtsDisableButton);
        console.log('upload type == ' + uploadType);
  //once clicked, grey out so user doesn't click again, or at least knows that the click took.
        if (uploadType == 'rts'){
            this.rtsDisableButton = true;
        
        }else{
           
            this.poDisableButton = true;
        
        }
        console.log("this.rtsDisableButton == " + this.rtsDisableButton);
        createCaseItems({
            parentId: theRecId,
            data: JSON.stringify(jsonData)
        })
            .then(result => {
                window.console.log('result ===> '+result);
                window.console.log('result ===> ' + JSON.stringify(result));

             
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: 'Success',
                        message: 'Case items were created from the uploaded CSV file.',
                        variant: 'success',
                    }),
                );
            })
            .catch(error => {
                this.error = error;
                this.errorMessage = JSON.stringify(error);
                console.log(this.errorMessage);
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: 'Error',
                        message: JSON.stringify(error),
                        variant: 'error',
                    }),
                );     
            })
         
    }
    
    checkboxChanged(event){
        console.log('event.target.label == ' + event.target.label);
        console.log('event.target.name ==' + event.target.name)
        console.log('event.target.checked == ' + event.target.checked );
        var theStartRow = 0;
      if (event.target.checked == true){
         theStartRow = 1;
      }else{
         theStartRow = 0;
      }
      console.log('after setting theStartRow');
      if (event.target.name == 'poHasHeaderRow'){
        this.poStartRow = theStartRow;
      }else{
      this.rtsStartRow = theStartRow;
      }
      console.log('this.rtsStartRow == ' + this.rtsStartRow);
    }

    rtsUploadFileHandler(event){
        this.uploadFileHandler(event,'rts');
    }
    poUploadFileHandler(event){
        this.uploadFileHandler(event,'po');
    }

    uploadFileHandler(event,uploadType) {
        // Get the list of records from the uploaded files
        console.log('event.target.label == ' + event.target.label);
        console.log('event.target.accept == ' + event.target.accept);
        const uploadedFiles = event.detail.files;
        const theRecId = event.target.recordId; //'5005600000AdHpRAAV';
      
        console.log('in uploadFileHandler, the recordId == ' + theRecId);

        // calling apex class csvFileread method
        //    csvFileRead({contentDocumentId : uploadedFiles[0].documentId, parentId : theRecId})
        //first read file and display for review, then present a submit button.
        console.log('before theStartRow check. uploadType == ' + uploadType);
        let theStartRow = (uploadType === 'po') ? this.poStartRow : this.rtsStartRow ;
        console.log('after theStartRow check, theStartRow == ' + theStartRow);
        csvReadFileRAPO({contentDocumentId : uploadedFiles[0].documentId, parentId : theRecId, startRow : theStartRow, lineType:uploadType})
        .then(result => {
            window.console.log('result ===> '+result);
            window.console.log('result ===> ' + JSON.stringify(result));
            if (uploadType == 'rts'){
                this.rtsData = result;
                this.rtsDisableButton = false;
                this.rtsErrorMessage = '';
            }else{
                this.poData = result;
                this.poDisableButton = false;
                this.poErrorMessage = '';
            }
          
            this.recordId = theRecId;
            console.log('in uploadFileHandler,this.recordId == ' + this.recordId);
           
            this.dispatchEvent(
                new ShowToastEvent({
                    title: 'Success',
                    message: 'File uploaded. Review the data before clicking "Create" to create the case items.',
                    variant: 'success',
                }),
            );
        })
        .catch(error => {
            this.error = error;
            let errormessage = 'Error';
           
            if ( error.body.message) {
                errormessage =error.body.message;
                if (uploadType == 'po') {
                    this.poErrorMessage = error.body.message;
                }else if (uploadType == 'rts'){
                    this.rtsErrorMessage = error.body.message;
                }
            }
            this.dispatchEvent(
                new ShowToastEvent({
                    title: 'Error',
                    message: errormessage,
                    variant: 'error',
                }),
            );     
        })

    }
}