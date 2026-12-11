import { LightningElement,api } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';

export default class AS400WSConsumer extends LightningElement {
    @api result;
    u;
    makeTheRequest(){
            // eslint-disable-next-line no-console
            console.log('in makeTheRequest');
            let theU = "https://as400.shimano.com:8443/web/services/utility/P5557816/PRESTO/KENCHAN";
            let theURL = theU;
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
               this.result = values;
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