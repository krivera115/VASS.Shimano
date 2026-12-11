import { LightningElement, api,wire,track } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { getRecord , getFieldValue} from 'lightning/uiRecordApi';
import Product_NAME_FIELD from '@salesforce/schema/Product2.Name';
import Product_ExternalID_FIELD from '@salesforce/schema/Product2.External_Id__c';

const fields = [
    Product_NAME_FIELD,
    Product_ExternalID_FIELD
];
export default class RESTfulATP extends LightningElement {
    @api result;
    @api productName;
    @api recordId;
    @track theProduct;
    u;

    @wire (getRecord, { recordId: '$recordId', fields })
    theProduct; 

    get prodName(){
        return getFieldValue(this.theProduct.data,Product_NAME_FIELD);
    }
    get prodExternalId(){
     return getFieldValue(this.theProduct.data,Product_ExternalID_FIELD);
    }
    makeTheRequest(){
        // eslint-disable-next-line no-console
        console.log("in makeTheRequest ");
            // eslint-disable-next-line no-console
            console.log("in makeTheRequest this.prodName ===" + this.prodName );
            let theU = "https://snape.shimano.com/shopify/api/Atp";
            
            let theURL = theU + '/' + this.prodName;

        if (this.u !== undefined){
            theURL = this.u;
        }
         

        let theMethod = "GET";
        this.makeRequest(theURL,theMethod)
        .then(values => { 
                // eslint-disable-next-line no-console
                console.log('Success!');
               // eslint-disable-next-line no-console
               console.log(values);
               //format the result 
               let theJSONOBj = JSON.parse(values);
                
               this.result = theJSONOBj.qty;
        })
        .catch(error => {
            // eslint-disable-next-line no-console
           console.log("In make the request-promise error");
           
           let theMsg = this.getErrorMessage(error);
               // eslint-disable-next-line no-console
               console.log("In makeTheRequest-promise error theMsg");
               // eslint-disable-next-line no-console
               console.log(theMsg);
            
           this.dispatchEvent(
               new ShowToastEvent({
                   title: 'Error querying for product record',
                   message: theMsg,
                   variant: 'error'
               })
           );
       });
    }

    makeRequest(url, method) {
 
        // Create the XHR request
        var request;
// eslint-disable-next-line no-console
console.log('In makeRequest, url ===' + url) ;
 
         request = new XMLHttpRequest();
    
        // Return it as a Promise
        return new Promise(function (resolve, reject) {
    
            // Setup our listener to process compeleted requests
            request.onreadystatechange = function () {
    
                // Only run if the request is complete
                if (request.readyState !== 4) return;
    
                // Process the response
                if (request.status >= 200 && request.status < 300) {
                    // If successful
                    // eslint-disable-next-line no-console
                    console.log('In makeRequest, request.status ===' + request.status) ;
                    // eslint-disable-next-line no-console
                    console.log('In makeRequest, request.reqponse ===' + request.response) ;

                    resolve(request.response);
                } else {
                    // If failed
                    reject({
                        status: request.status,
                        statusText: request.statusText
                    });
                }
    
            };
            // eslint-disable-next-line no-console
            console.log('In makeRequest about to call request.open') ;
            request.open(method,url,true);
            request.send();
        });
    }
    handleUChange(event) {
        this.u= event.target.value;
    }
    getErrorMessage(error){
        let theMsg = "";

        if (error.body === undefined){
            //
            theMsg = error.toString();
        }else if(error.body.message === undefined){
            theMsg = error.body;
        }else{
            theMsg = error.body.message;
        }
        return theMsg;
    }
}